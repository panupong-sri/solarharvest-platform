"use client";

import { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { Line, Sky, Environment } from "@react-three/drei";
import { SceneControls } from "@/components/threed/SceneControls";
import * as THREE from "three";
import { PanelArray, panelQuaternion, type Mounting, type PanelItem } from "./PanelArray";
import { SunLight } from "./SunLight";
import {
  FlatRoofBuilding,
  PitchedRoofHouse,
  pitchedHouseLayout,
  flatBuildingFootprint,
  FLAT_BUILDING_HEIGHT_M,
  GABLE_OVERHANG,
  HOUSE_WALL_H,
} from "./RooftopMount";
import { FloatingMount, WaterSurface, Bob, FPV_DECK_Y } from "./FloatingMount";
import { GrassGround, GravelStrip, Trees, Fence, InverterSkid, type PlanRect } from "./Surroundings";
import { NightSky } from "./NightSky";
import { DcSide, GridSide } from "./ElectricalSystem";
import { moonPosition, nightFactor, sunDirectionVector } from "@/lib/sunLighting";
import { electricalRoutes, FARM_SERVICE_STRIP_M, type P3, type RouteSite } from "@/lib/electricalRoutes";
import type { ScenePanelPosition, GroundBounds } from "@/lib/samplePanelGrid";

export type SceneMount = "farm" | "rooftop-flat" | "rooftop-pitched" | "fpv";

/** What the 3D system needs to know about the design behind it. */
export type SceneElectrical = {
  /** Strings on one inverter; fewer are drawn when the sample is smaller. */
  strings: number;
  transformer: boolean;
  central: boolean;
};

const HORIZON_STOPS: { alt: number; color: string }[] = [
  { alt: -8, color: "#24345a" },
  { alt: -2, color: "#4a3a52" },
  { alt: 1, color: "#e9a878" },
  { alt: 8, color: "#ecd3b6" },
  { alt: 22, color: "#d5e0ea" },
  { alt: 90, color: "#c9d9e8" },
];

/** Fog/horizon haze color, tuned to sit under the procedural sky's horizon
 * band so the ground dissolves into it instead of ending at a hard edge. */
function horizonColor(altDeg: number): string {
  const s = HORIZON_STOPS;
  if (altDeg <= s[0].alt) return s[0].color;
  for (let i = 0; i < s.length - 1; i++) {
    if (altDeg <= s[i + 1].alt) {
      const t = (altDeg - s[i].alt) / (s[i + 1].alt - s[i].alt);
      return "#" + new THREE.Color(s[i].color).lerp(new THREE.Color(s[i + 1].color), t).getHexString();
    }
  }
  return s[s.length - 1].color;
}

function rectLine(r: PlanRect, y: number): [number, number, number][] {
  return [
    [r.minX, y, r.maxZ],
    [r.maxX, y, r.maxZ],
    [r.maxX, y, r.minZ],
    [r.minX, y, r.minZ],
    [r.minX, y, r.maxZ],
  ];
}

function boundsToRect(b: GroundBounds, inset = 0): PlanRect {
  // Layout y (north) maps to world -z.
  return { minX: b.minX + inset, maxX: b.maxX - inset, minZ: -b.maxY + inset, maxZ: -b.minY - inset };
}

/** Connection points of each drawn string, nearest the inverter first. A row
 * is one string, except E-W rows, which hold one string per facing. */
function stringTerminals(
  items: PanelItem[],
  W: number,
  L: number,
  opts: { ewPairs: boolean; tracker: boolean; nearIsLeft: boolean; max: number },
): P3[][] {
  const strings = new Map<string, P3[]>();
  const local = new THREE.Vector3();
  items.forEach((it, i) => {
    const west = opts.ewPairs && i % 2 === 0;
    const key = `${it.rowKey}${west ? "w" : ""}`;
    const points = strings.get(key) ?? [];
    strings.set(key, points);
    const [x, y, z] = it.position;
    if (opts.tracker) {
      // Along the torque tube, which stays put while the modules turn.
      for (const dx of [-W / 2, W / 2]) points.push([x + dx, y - 0.14, z]);
    } else if (opts.ewPairs) {
      // The two facings run along opposite ends of the tents.
      points.push([x, y + 0.06, z + (west ? -1 : 1) * (W / 2)]);
    } else {
      // Along the raised edge, where the junction boxes are easy to see.
      for (const dx of [-W / 2, W / 2]) {
        local.set(dx, 0.05, L / 2 - 0.05).applyQuaternion(it.quaternion);
        points.push([x + local.x, y + local.y, z + local.z]);
      }
    }
  });
  return [...strings.values()]
    .slice(0, opts.max)
    .map((points) => points.sort((a, b) => (opts.nearIsLeft ? a[0] - b[0] : b[0] - a[0])));
}

/** Illustrative sample-area 3D preview for the SolarHarvest Layout Estimate
 * pane. World axes: +X east, -Z north, +Y up. All materials/textures are
 * procedural (no remote assets). Each mount type gets its own context:
 * fenced ground-mount farm, commercial flat-roof building, gable house with
 * a flush array, or a pontoon platform on a pond. */
export function Scene({
  panels,
  groundBounds,
  panelWidthM,
  panelLengthM,
  tiltDeg,
  setbackM,
  sunAltitudeDeg,
  sunAzimuthCompassDeg,
  mount,
  orientationOverride,
  ewPairs = false,
  siteFacingDeg = 180,
  cols,
  electrical,
  flow = 0,
  showMarkers = true,
}: {
  panels: ScenePanelPosition[];
  groundBounds: GroundBounds;
  panelWidthM: number;
  panelLengthM: number;
  tiltDeg: number;
  setbackM: number;
  sunAltitudeDeg: number;
  sunAzimuthCompassDeg: number;
  mount: SceneMount;
  orientationOverride?: { tiltDeg: number; azimuthCompassDeg: number };
  ewPairs?: boolean;
  /** Compass direction the rows face. The site is built facing south in a
   * local frame and turned as a whole (a pitched house turns itself). */
  siteFacingDeg?: number;
  /** Modules per drawn row, if fewer than the standard sample. */
  cols?: number;
  /** Draws the strings, inverter and grid connection. */
  electrical?: SceneElectrical;
  /** Live power as a share of the inverter's rating. */
  flow?: number;
  showMarkers?: boolean;
}) {
  const yaw = mount === "rooftop-pitched" ? 0 : ((180 - siteFacingDeg) * Math.PI) / 180;
  const L = panelLengthM;

  /** Height of the module centre above whatever it stands on. */
  const centerHeightM = useMemo(() => {
    // Trackers sweep through steep angles — size clearance for the
    // worst case so modules never dip into the ground mid-animation.
    if (orientationOverride) return 0.45 + L / 2;
    const halfRise = (L / 2) * Math.sin((tiltDeg * Math.PI) / 180);
    if (mount === "farm") return 0.7 + halfRise;
    if (mount === "rooftop-flat") return 0.3 + halfRise;
    return 0.14 + halfRise; // fpv: short struts off the main float
  }, [mount, tiltDeg, L, orientationOverride]);

  const house = useMemo(
    () =>
      mount === "rooftop-pitched"
        ? pitchedHouseLayout({ count: panels.length, cols, panelWidthM, panelLengthM, tiltDeg, setbackM })
        : null,
    [mount, panels.length, cols, panelWidthM, panelLengthM, tiltDeg, setbackM],
  );

  const deckY = mount === "rooftop-flat" ? FLAT_BUILDING_HEIGHT_M : mount === "fpv" ? FPV_DECK_Y : 0;

  const items = useMemo<PanelItem[]>(() => {
    const overrideQ = orientationOverride
      ? panelQuaternion(orientationOverride.tiltDeg, orientationOverride.azimuthCompassDeg - siteFacingDeg + 180)
      : null;
    return panels.map((p) => ({
      position: [p.x, deckY + centerHeightM, -p.y],
      quaternion: overrideQ ?? panelQuaternion(tiltDeg, p.azimuthCompassDeg),
      rowKey: Math.round(p.y * 100),
    }));
  }, [panels, deckY, centerHeightM, tiltDeg, orientationOverride, siteFacingDeg]);

  const mounting: Mounting = orientationOverride
    ? "tracker"
    : mount === "rooftop-flat"
      ? "ballast"
      : mount === "fpv"
        ? "float"
        : "ground";

  const arrayRect = useMemo(() => boundsToRect(groundBounds), [groundBounds]);

  const arrayRadius = Math.hypot(arrayRect.maxX - arrayRect.minX + 7, arrayRect.maxZ - arrayRect.minZ + 7) / 2;
  // With a grid connection on the bank, the pond is kept smaller to stay in view.
  const waterRadius = electrical ? arrayRadius + 6 : Math.max(arrayRadius + 9, arrayRadius * 2.4);

  const isTracker = !!orientationOverride;
  const maxStrings = electrical?.strings ?? 0;
  const terminals = useMemo<P3[][]>(
    () =>
      maxStrings > 0
        ? stringTerminals(house?.items ?? items, panelWidthM, panelLengthM, {
            ewPairs,
            tracker: isTracker,
            nearIsLeft: mount === "farm",
            max: maxStrings,
          })
        : [],
    [maxStrings, house, items, panelWidthM, panelLengthM, ewPairs, isTracker, mount],
  );
  const transformer = !!electrical?.transformer;
  const routes = useMemo(() => {
    if (terminals.length === 0) return null;
    const routeSite: RouteSite = house
      ? {
          mount: "rooftop-pitched",
          houseW: house.houseW,
          halfDepth: house.halfDepth,
          wallH: HOUSE_WALL_H,
          overhang: GABLE_OVERHANG,
        }
      : mount === "rooftop-flat"
        ? { mount, array: arrayRect, roof: flatBuildingFootprint(groundBounds), deckY }
        : mount === "fpv"
          ? { mount, array: arrayRect, shoreR: waterRadius }
          : { mount: "farm", array: arrayRect };
    return electricalRoutes(routeSite, terminals, transformer);
  }, [terminals, house, mount, arrayRect, groundBounds, deckY, waterRadius, transformer]);
  // Trackers rebuild the cables as they turn; the site around them must not
  // change with them, or the camera would reset.
  const extentKey = routes ? JSON.stringify(routes.extent) : null;
  const extent = useMemo<PlanRect | null>(() => (extentKey ? JSON.parse(extentKey) : null), [extentKey]);

  // Farm context: fence on the site boundary, gravel access road to the
  // south and an inverter skid by the gate.
  const farm = useMemo(() => {
    if (mount !== "farm") return null;
    const fence = { ...arrayRect, minX: arrayRect.minX - (maxStrings > 0 ? FARM_SERVICE_STRIP_M : 0) };
    const road: PlanRect = {
      minX: fence.minX - 6,
      maxX: fence.maxX + 3,
      minZ: fence.maxZ + 1.2,
      maxZ: fence.maxZ + 4.4,
    };
    const skid: [number, number, number] = [fence.minX - 2.4, 0, fence.maxZ - 1.3];
    return { fence, road, skid };
  }, [mount, arrayRect, maxStrings]);

  /** Plan-view footprint of everything man-made (camera fit + tree keep-out). */
  const site = useMemo<PlanRect>(() => {
    if (house && extent) {
      // The house is turned to its azimuth, so allow for the pole on any side.
      const r = Math.max(house.radius + 1, Math.hypot(extent.maxX, extent.minZ));
      return { minX: -r, maxX: r, minZ: -r, maxZ: r };
    }
    if (house)
      return { minX: -house.radius - 1, maxX: house.radius + 1, minZ: -house.radius - 1, maxZ: house.radius + 1 };
    if (mount === "rooftop-flat") return extent ?? flatBuildingFootprint(groundBounds);
    if (mount === "fpv") {
      const r = arrayRect;
      return { minX: r.minX - 3.5, maxX: extent?.maxX ?? r.maxX + 3.5, minZ: r.minZ - 3.5, maxZ: r.maxZ + 3.5 };
    }
    return { ...arrayRect, minX: extent?.minX ?? arrayRect.minX - 4.5, maxZ: arrayRect.maxZ + 4.5 };
  }, [house, mount, groundBounds, arrayRect, extent]);

  const siteCenter = useMemo<[number, number]>(
    () => [(site.minX + site.maxX) / 2, (site.minZ + site.maxZ) / 2],
    [site],
  );
  const siteRadius = Math.hypot(site.maxX - site.minX, site.maxZ - site.minZ) / 2;
  const topY = house
    ? 3 + house.rise + 1
    : mount === "rooftop-flat"
      ? FLAT_BUILDING_HEIGHT_M + 2
      : deckY + centerHeightM * 2;

  // The pole may run out of frame: the array and inverter matter more.
  const camDist = (siteRadius * 1.45 + topY * 1.2 + 3) * (electrical ? (house ? 0.62 : mount === "fpv" ? 0.9 : 0.72) : 1);
  const groundRadius = camDist * 7;

  const target = useMemo<[number, number, number]>(() => {
    const ty = house ? (3 + house.rise) * 0.5 : mount === "rooftop-flat" ? FLAT_BUILDING_HEIGHT_M * 0.7 : topY * 0.35;
    const [x, z] = siteCenter;
    return [x * Math.cos(yaw) + z * Math.sin(yaw), ty, z * Math.cos(yaw) - x * Math.sin(yaw)];
  }, [house, mount, topY, siteCenter, yaw]);

  // R3F rebuilds the camera whenever the `camera` prop's contents change, so
  // keep it memoised on geometry only (not on the time-of-day slider).
  const camera = useMemo(
    () => ({
      position: [target[0] + camDist * 0.55, target[1] + camDist * 0.3, target[2] + camDist * 0.66] as [
        number,
        number,
        number,
      ],
      fov: 42,
      near: 0.1,
      far: camDist * 30,
    }),
    [target, camDist],
  );

  const treeAvoid = useMemo<PlanRect[]>(() => {
    if (farm) return [site, farm.road];
    // The house can be yawed to any azimuth; keep its front path clear too.
    if (house) {
      const r = house.radius + 7;
      return [{ minX: -r, maxX: r, minZ: -r, maxZ: r }];
    }
    return [site];
  }, [farm, house, site]);

  const sunDir = useMemo(() => {
    const [x, y, z] = sunDirectionVector(sunAltitudeDeg, sunAzimuthCompassDeg);
    return new THREE.Vector3(x, y, z);
  }, [sunAltitudeDeg, sunAzimuthCompassDeg]);
  const haze = horizonColor(sunAltitudeDeg);
  const night = nightFactor(sunAltitudeDeg);
  const skyProps = { sunPosition: sunDir, turbidity: 6.5, rayleigh: 1.4, mieCoefficient: 0.004, mieDirectionalG: 0.86 };

  const setbackRect = boundsToRect(groundBounds, setbackM);
  const showSetback = mount === "farm" || mount === "rooftop-flat";
  const lineY = mount === "rooftop-flat" ? FLAT_BUILDING_HEIGHT_M + 0.02 : 0.03;

  const panelsNode = (
    <PanelArray
      items={items}
      panelWidthM={panelWidthM}
      panelLengthM={panelLengthM}
      mounting={mounting}
      baseY={deckY}
      postsAtPanelEnds={ewPairs}
    />
  );

  const dcNode = routes && (
    <DcSide routes={routes} flow={flow} markers={showMarkers} terminals={terminals} central={!!electrical?.central} />
  );
  // A pitched house turns itself inside the scene; its wiring turns with it.
  const houseYaw = house ? ((180 - (panels[0]?.azimuthCompassDeg ?? 180)) * Math.PI) / 180 : 0;

  return (
    <Canvas
      className="scene-touch"
      shadows
      dpr={[1, 2]}
      camera={camera}
      gl={{ antialias: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 0.85;
      }}
    >
      <color attach="background" args={[haze]} />
      <fog attach="fog" args={[haze, camDist * 2.2, groundRadius * 0.9]} />
      <Sky distance={camDist * 25} {...skyProps} />
      {/* Image-based lighting from the same procedural sky, rendered into a
          cube map locally — gives the glass, water and metal real sky
          reflections without fetching an HDRI. */}
      <Environment frames={Infinity} resolution={128} environmentIntensity={0.18 + 0.3 * night}>
        <Sky distance={400} {...skyProps} />
        {night > 0 && (
          <mesh>
            <sphereGeometry args={[150, 16, 12]} />
            <meshBasicMaterial color="#5f7fb8" side={THREE.BackSide} transparent opacity={night} />
          </mesh>
        )}
      </Environment>

      <NightSky
        radius={camDist * 11}
        night={night}
        horizon={haze}
        moon={moonPosition(sunAltitudeDeg, sunAzimuthCompassDeg)}
      />

      <SunLight
        altitudeDeg={sunAltitudeDeg}
        azimuthCompassDeg={sunAzimuthCompassDeg}
        radius={Math.max(siteRadius, 8)}
        target={target}
      />

      <group rotation={[0, yaw, 0]}>
        {mount === "fpv" ? (
          <>
            <WaterSurface radius={waterRadius} farRadius={groundRadius} />
            <Trees
              center={siteCenter}
              innerRadius={waterRadius + 4}
              outerRadius={waterRadius + 28}
              count={70}
              avoid={treeAvoid}
              seed={4}
              y={0.3}
            />
            <Bob>
              <FloatingMount
                panels={panels}
                groundBounds={groundBounds}
                panelWidthM={panelWidthM}
                panelLengthM={panelLengthM}
                tiltDeg={tiltDeg}
              />
              {panelsNode}
              {dcNode}
            </Bob>
          </>
        ) : (
          <>
            <GrassGround radius={groundRadius} />
            <Trees
              center={siteCenter}
              innerRadius={siteRadius + (mount === "farm" ? 7 : 4)}
              outerRadius={siteRadius + (mount === "farm" ? 34 : 24)}
              count={mount === "farm" ? 60 : 36}
              avoid={treeAvoid}
              seed={mount === "farm" ? 2 : 3}
            />
          </>
        )}

        {farm && (
          <>
            <Fence rect={farm.fence} />
            <GravelStrip rect={farm.road} />
            {!routes && <InverterSkid position={farm.skid} />}
          </>
        )}

        {mount === "rooftop-flat" && <FlatRoofBuilding groundBounds={groundBounds} />}
        {house && (
          <PitchedRoofHouse
            layout={house}
            panelWidthM={panelWidthM}
            panelLengthM={panelLengthM}
            azimuthCompassDeg={panels[0]?.azimuthCompassDeg ?? 180}
          />
        )}

        {showSetback && (
          <>
            {mount === "rooftop-flat" && (
              <Line
                points={rectLine(arrayRect, lineY)}
                color="#8a94a3"
                lineWidth={1.5}
                dashed
                dashSize={0.3}
                gapSize={0.2}
              />
            )}
            <Line points={rectLine(setbackRect, lineY + 0.005)} color="#e08a1e" lineWidth={2} />
          </>
        )}

        {mount !== "fpv" && mount !== "rooftop-pitched" && panelsNode}
        {routes && (
          <group rotation={[0, houseYaw, 0]}>
            {mount !== "fpv" && dcNode}
            <GridSide routes={routes} flow={flow} markers={showMarkers} />
          </group>
        )}
      </group>

      <SceneControls
        makeDefault
        target={target}
        enableDamping
        dampingFactor={0.08}
        maxPolarAngle={Math.PI * 0.48}
        minDistance={Math.max(2, siteRadius * 0.3)}
        maxDistance={camDist * 3}
      />
    </Canvas>
  );
}
