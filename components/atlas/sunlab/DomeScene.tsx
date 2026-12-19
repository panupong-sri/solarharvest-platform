"use client";

import { useEffect, useMemo } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import { SceneControls } from "@/components/threed/SceneControls";
import * as THREE from "three";
import { PanelArray, panelQuaternion, type Mounting, type PanelItem } from "@/components/threed/PanelArray";
import { panelFaces, sunVector, type Arrangement, type Setup, type SiteInfo, type SolarType, type Vec } from "@/lib/atlas/engine";
import { MONTH_START } from "@/lib/hourlyYear";

const R = 2.7;
const PANEL_W = 1.04;
const PANEL_L = 1.72;
const LIFT: Record<SolarType, number> = { farm: 0.3, floating: 0.2, rooftop: 0.2 };
const GROUND: Record<SolarType, { color: string; roughness: number; metalness: number }> = {
  farm: { color: "#243b34", roughness: 1, metalness: 0 },
  floating: { color: "#15466b", roughness: 0.25, metalness: 0.35 },
  rooftop: { color: "#4b5565", roughness: 0.95, metalness: 0 },
};

const toScene = ([e, n, u]: Vec, r = R): [number, number, number] => [e * r, u * r, -n * r];

/** Daylight path of the sun, split where it dips below the horizon. */
function dayArc(site: SiteInfo, day: number): [number, number, number][][] {
  const runs: [number, number, number][][] = [[]];
  for (let q = 0; q <= 144; q++) {
    const v = sunVector(site, day * 24 + q / 6);
    if (v[2] >= 0) runs[runs.length - 1].push(toScene(v));
    else if (runs[runs.length - 1].length) runs.push([]);
  }
  return runs.filter((r) => r.length > 1);
}

/** Where the sun stands at one clock hour through the year. */
function yearLoop(site: SiteInfo, hour: number): [number, number, number][] {
  const points = Array.from({ length: 74 }, (_, i) => sunVector(site, (i % 73) * 5 * 24 + hour));
  return points.every((v) => v[2] > 0) ? points.map((v) => toScene(v)) : [];
}

function Arrow({ from, dir }: { from: [number, number, number]; dir: [number, number, number] }) {
  const tip: [number, number, number] = [from[0] + dir[0] * 0.95, from[1] + dir[1] * 0.95, from[2] + dir[2] * 0.95];
  const turn = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()),
    [dir],
  );
  return (
    <>
      <Line points={[from, tip]} color="#8ab8e3" lineWidth={2} />
      <mesh position={tip} quaternion={turn}>
        <coneGeometry args={[0.055, 0.16, 16]} />
        <meshBasicMaterial color="#8ab8e3" />
      </mesh>
    </>
  );
}

function makeGlow(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(255,236,190,1)");
  g.addColorStop(0.25, "rgba(255,190,90,0.55)");
  g.addColorStop(1, "rgba(255,150,40,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Widens the view on narrow screens so the whole dome stays visible. */
function FitDome() {
  const get = useThree((s) => s.get);
  const aspect = useThree((s) => s.size.width / s.size.height);
  useEffect(() => {
    const { camera, invalidate } = get();
    const lens = camera as THREE.PerspectiveCamera;
    const half = Math.tan((20 * Math.PI) / 180) * Math.max(1, 1.45 / aspect);
    lens.fov = (2 * Math.atan(half) * 180) / Math.PI;
    lens.updateProjectionMatrix();
    invalidate();
  }, [get, aspect]);
  return null;
}

const MOUNTING: Record<SolarType, Mounting> = { farm: "ground", floating: "float", rooftop: "ballast" };

function panelItems(type: SolarType, arrangement: Arrangement, faces: { tilt: number; azimuth: number }[]): PanelItem[] {
  return faces.map(({ tilt, azimuth }, i) => {
    const t = (tilt * Math.PI) / 180;
    const a = (azimuth * Math.PI) / 180;
    const tracking = arrangement === "single" || arrangement === "dual";
    const y = tracking ? 1.12 : LIFT[type] + (Math.sin(t) * PANEL_L) / 2;
    // E-W pairs lean together, each panel on the side it faces.
    const out = arrangement === "ew" ? (Math.cos(t) * PANEL_L) / 2 + 0.04 : 0;
    return { position: [Math.sin(a) * out, y, -Math.cos(a) * out], quaternion: panelQuaternion(tilt, azimuth), rowKey: i };
  });
}

export default function DomeScene({ site, setup, day, hour }: { site: SiteInfo; setup: Setup; day: number; hour: number }) {
  const glowMap = useMemo(() => makeGlow(), []);
  useEffect(() => () => glowMap.dispose(), [glowMap]);

  const months = useMemo(() => MONTH_START.map((d) => dayArc(site, d + 20)).flat(), [site]);
  const loops = useMemo(() => [6, 8, 10, 12, 14, 16, 18].map((h) => yearLoop(site, h)).filter((p) => p.length), [site]);
  const today = useMemo(() => dayArc(site, day), [site, day]);

  const sun = sunVector(site, day * 24 + hour);
  const up = sun[2] > 0;
  const sunAt = toScene(sun);
  const { arrangement, tilt, azimuth, type } = setup;
  const items = useMemo(
    () => panelItems(type, arrangement, panelFaces({ arrangement, tilt, azimuth }, sunVector(site, day * 24 + hour))),
    [type, arrangement, tilt, azimuth, site, day, hour],
  );
  const tracking = arrangement === "single" || arrangement === "dual";
  const centre: [number, number, number] = [0, items[0].position[1], 0];
  const ground = GROUND[type];

  return (
    <Canvas className="scene-touch" shadows dpr={[1, 2]} frameloop="demand" camera={{ position: [3.1, 3.2, 5.6], fov: 40 }}>
      <FitDome />
      <directionalLight
        position={up ? sunAt : [0, 4, 0]}
        intensity={up ? 1 + 2.6 * Math.min(1, sun[2] * 2.5) : 0}
        color={sun[2] < 0.25 ? "#ffc68a" : "#fff1dc"}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-2.2}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
      />
      <hemisphereLight args={["#a9c8f5", "#31415c", up ? 2 : 1.1]} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[R, 96]} />
        <meshStandardMaterial {...ground} />
      </mesh>
      {[1, 2 / 3, 1 / 3].map((k) => (
        <mesh key={k} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <ringGeometry args={[R * k - 0.012, R * k, 96]} />
          <meshBasicMaterial color="#5f7fa6" transparent opacity={k === 1 ? 0.9 : 0.3} />
        </mesh>
      ))}

      {months.map((p, i) => (
        <Line key={`m${i}`} points={p} color="#d98a1f" lineWidth={1} transparent opacity={0.3} />
      ))}
      {loops.map((p, i) => (
        <Line key={`l${i}`} points={p} color="#8ab8e3" lineWidth={1} transparent opacity={0.28} />
      ))}
      {today.map((p, i) => (
        <Line key={`t${i}`} points={p} color="#ffd27a" lineWidth={3} />
      ))}

      {up && (
        <>
          <mesh position={sunAt}>
            <sphereGeometry args={[0.11, 24, 24]} />
            <meshBasicMaterial color="#fff3d0" />
          </mesh>
          <sprite position={sunAt} scale={[1.1, 1.1, 1]}>
            <spriteMaterial map={glowMap} blending={THREE.AdditiveBlending} depthWrite={false} transparent />
          </sprite>
          <Line points={[sunAt, centre]} color="#ffd27a" lineWidth={1.2} dashed dashSize={0.09} gapSize={0.07} transparent opacity={0.75} />
        </>
      )}

      <PanelArray
        items={items}
        panelWidthM={PANEL_W}
        panelLengthM={PANEL_L}
        mounting={tracking ? "tracker" : MOUNTING[type]}
        postsAtPanelEnds={arrangement === "ew"}
      />
      {items.map((it) => {
        const n = new THREE.Vector3(0, 1, 0).applyQuaternion(it.quaternion);
        return <Arrow key={it.rowKey} from={it.position} dir={[n.x, n.y, n.z]} />;
      })}

      {["N", "E", "S", "W"].map((label, i) => {
        const a = (i * Math.PI) / 2;
        return (
          <Html
            key={label}
            center
            position={[Math.sin(a) * (R + 0.25), 0, -Math.cos(a) * (R + 0.25)]}
            zIndexRange={[5, 0]}
            className="pointer-events-none font-mono text-sm font-semibold text-haze-100 select-none"
          >
            {label}
          </Html>
        );
      })}
      <SceneControls target={[0, 0.75, 0]} enablePan={false} enableZoom={false} minPolarAngle={0.15} maxPolarAngle={Math.PI * 0.49} />
    </Canvas>
  );
}
