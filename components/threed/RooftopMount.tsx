"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { GroundBounds } from "@/lib/samplePanelGrid";
import { Instanced, composeMatrix } from "./Instanced";
import { PanelArray, panelQuaternion, type PanelItem } from "./PanelArray";
import { makeMembraneTexture, makePlasterTexture, makeRoofTileTexture, makeGravelTexture } from "./textures";

/* ------------------------------------------------------------------------ */
/* Shared bits                                                              */
/* ------------------------------------------------------------------------ */

type Win = { x: number; y: number; z: number; w: number; h: number; rotY: number };

/** Window openings as instanced frame + glass + sill. `z` is the wall's outer
 * face; each window protrudes slightly so it reads in grazing light. */
function Windows({ wins, frameColor, glassColor = "#22313f" }: { wins: Win[]; frameColor: string; glassColor?: string }) {
  const { frames, glass, sills } = useMemo(() => {
    const frames: THREE.Matrix4[] = [];
    const glass: THREE.Matrix4[] = [];
    const sills: THREE.Matrix4[] = [];
    for (const w of wins) {
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), w.rotY);
      const base = composeMatrix([w.x, w.y, w.z], q);
      frames.push(base.clone().multiply(composeMatrix([0, 0, 0.02], null, [w.w + 0.12, w.h + 0.12, 1])));
      glass.push(base.clone().multiply(composeMatrix([0, 0, 0.045], null, [w.w, w.h, 1])));
      sills.push(base.clone().multiply(composeMatrix([0, -w.h / 2 - 0.08, 0.07], null, [w.w + 0.22, 1, 1])));
    }
    return { frames, glass, sills };
  }, [wins]);

  return (
    <group>
      <Instanced matrices={frames}>
        <boxGeometry args={[1, 1, 0.06]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} />
      </Instanced>
      <Instanced matrices={glass} castShadow={false}>
        <boxGeometry args={[1, 1, 0.02]} />
        <meshPhysicalMaterial color={glassColor} roughness={0.04} metalness={0.2} clearcoat={1} envMapIntensity={1.4} />
      </Instanced>
      <Instanced matrices={sills}>
        <boxGeometry args={[1, 0.05, 0.16]} />
        <meshStandardMaterial color="#d6d3cc" roughness={0.8} />
      </Instanced>
    </group>
  );
}

/** Evenly spaced window x-positions along a wall of the given length. */
function spread(length: number, spacing: number, margin: number): number[] {
  const n = Math.max(1, Math.floor((length - 2 * margin) / spacing) + 1);
  const span = (n - 1) * spacing;
  return Array.from({ length: n }, (_, i) => -span / 2 + i * spacing);
}

/** Disposes a memoised texture/geometry when it is replaced or unmounted. */
function useDispose(obj: { dispose: () => void }) {
  useEffect(() => () => obj.dispose(), [obj]);
}

/* ------------------------------------------------------------------------ */
/* Flat roof: two-storey commercial building                                */
/* ------------------------------------------------------------------------ */

export const FLAT_BUILDING_HEIGHT_M = 7.2;
const FLAT_STOREY_M = 3.6;
const FLAT_EDGE_M = 0.35; // building edge beyond the array bounds
/** Service strip on the north side of the roof (HVAC + stair bulkhead),
 * kept outside the array bounds so plant never collides with modules. */
export const FLAT_SERVICE_STRIP_M = 4.5;
const PARAPET_H = 0.75;
const PARAPET_T = 0.25;

export function flatBuildingFootprint(b: GroundBounds) {
  return {
    minX: b.minX - FLAT_EDGE_M,
    maxX: b.maxX + FLAT_EDGE_M,
    // world z = -y (north is -z); service strip extends north.
    minZ: -b.maxY - FLAT_EDGE_M - FLAT_SERVICE_STRIP_M,
    maxZ: -b.minY + FLAT_EDGE_M,
  };
}

/** Building whose roof deck top sits at `FLAT_BUILDING_HEIGHT_M`; the array
 * (rendered by the caller) stands on that deck. */
export function FlatRoofBuilding({ groundBounds }: { groundBounds: GroundBounds }) {
  const fp = flatBuildingFootprint(groundBounds);
  const w = fp.maxX - fp.minX;
  const d = fp.maxZ - fp.minZ;
  const cx = (fp.minX + fp.maxX) / 2;
  const cz = (fp.minZ + fp.maxZ) / 2;
  const H = FLAT_BUILDING_HEIGHT_M;

  const plaster = useMemo(() => {
    const t = makePlasterTexture("#dcd6cb");
    t.repeat.set(w / 3, H / 3);
    return t;
  }, [w, H]);
  useDispose(plaster);
  const membrane = useMemo(() => {
    const t = makeMembraneTexture();
    t.repeat.set(w / 3, d / 3);
    return t;
  }, [w, d]);
  useDispose(membrane);

  const wins = useMemo<Win[]>(() => {
    const out: Win[] = [];
    for (let floor = 0; floor < 2; floor++) {
      const y = floor * FLAT_STOREY_M + 1.75;
      for (const x of spread(w, 2.1, 1.4)) {
        // Leave the middle of the ground-floor south facade for the entrance.
        if (!(floor === 0 && Math.abs(x) < 1.8)) out.push({ x: cx + x, y, z: fp.maxZ, w: 1.5, h: 1.6, rotY: 0 });
        out.push({ x: cx + x, y, z: fp.minZ, w: 1.5, h: 1.6, rotY: Math.PI });
      }
      for (const z of spread(d, 2.1, 1.4)) {
        out.push({ x: fp.maxX, y, z: cz + z, w: 1.5, h: 1.6, rotY: Math.PI / 2 });
        out.push({ x: fp.minX, y, z: cz + z, w: 1.5, h: 1.6, rotY: -Math.PI / 2 });
      }
    }
    return out;
  }, [w, d, cx, cz, fp.maxZ, fp.minZ, fp.maxX, fp.minX]);

  const parapets: { pos: [number, number, number]; size: [number, number, number] }[] = [
    { pos: [cx, H + PARAPET_H / 2, fp.maxZ - PARAPET_T / 2], size: [w, PARAPET_H, PARAPET_T] },
    { pos: [cx, H + PARAPET_H / 2, fp.minZ + PARAPET_T / 2], size: [w, PARAPET_H, PARAPET_T] },
    { pos: [fp.maxX - PARAPET_T / 2, H + PARAPET_H / 2, cz], size: [PARAPET_T, PARAPET_H, d] },
    { pos: [fp.minX + PARAPET_T / 2, H + PARAPET_H / 2, cz], size: [PARAPET_T, PARAPET_H, d] },
  ];

  const serviceZ = fp.minZ + PARAPET_T + FLAT_SERVICE_STRIP_M / 2;

  return (
    <group>
      {/* Plinth */}
      <mesh position={[cx, 0.25, cz]} castShadow receiveShadow>
        <boxGeometry args={[w + 0.12, 0.5, d + 0.12]} />
        <meshStandardMaterial color="#6f6c66" roughness={0.9} />
      </mesh>
      {/* Main body */}
      <mesh position={[cx, H / 2, cz]} castShadow receiveShadow>
        <boxGeometry args={[w, H, d]} />
        <meshStandardMaterial map={plaster} roughness={0.92} />
      </mesh>
      {/* Floor-slab band between storeys */}
      <mesh position={[cx, FLAT_STOREY_M, cz]} castShadow receiveShadow>
        <boxGeometry args={[w + 0.08, 0.28, d + 0.08]} />
        <meshStandardMaterial color="#b9b3a8" roughness={0.85} />
      </mesh>
      <Windows wins={wins} frameColor="#3d4247" glassColor="#1d2c3a" />

      {/* Entrance: glazed doors + canopy */}
      <mesh position={[cx, 1.25, fp.maxZ + 0.03]}>
        <boxGeometry args={[2.4, 2.5, 0.06]} />
        <meshPhysicalMaterial color="#1b2733" roughness={0.05} metalness={0.3} clearcoat={1} />
      </mesh>
      <mesh position={[cx, 2.85, fp.maxZ + 0.8]} castShadow receiveShadow>
        <boxGeometry args={[3.6, 0.16, 1.6]} />
        <meshStandardMaterial color="#e9e6e0" roughness={0.7} />
      </mesh>

      {/* Roof deck membrane */}
      <mesh position={[cx, H + 0.005, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w - 2 * PARAPET_T, d - 2 * PARAPET_T]} />
        <meshStandardMaterial map={membrane} roughness={0.9} />
      </mesh>
      {parapets.map((p, i) => (
        <group key={i}>
          <mesh position={p.pos} castShadow receiveShadow>
            <boxGeometry args={p.size} />
            <meshStandardMaterial map={plaster} roughness={0.92} />
          </mesh>
          {/* Metal coping on top of the parapet */}
          <mesh position={[p.pos[0], H + PARAPET_H + 0.02, p.pos[2]]} castShadow>
            <boxGeometry args={[p.size[0] + 0.06, 0.04, p.size[2] + 0.06]} />
            <meshStandardMaterial color="#9ba1a6" metalness={0.6} roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Rooftop plant in the north service strip */}
      <group position={[cx - w * 0.22, H, serviceZ]}>
        <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 1.5, 1.6]} />
          <meshStandardMaterial color="#c3c7c9" metalness={0.4} roughness={0.5} />
        </mesh>
        {[-0.62, 0.62].map((x) => (
          <group key={x} position={[x, 1.51, 0]}>
            <mesh>
              <cylinderGeometry args={[0.55, 0.55, 0.04, 28]} />
              <meshStandardMaterial color="#2c3035" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.03, 0]}>
              <cylinderGeometry args={[0.12, 0.12, 0.04, 16]} />
              <meshStandardMaterial color="#8d9398" metalness={0.6} />
            </mesh>
          </group>
        ))}
      </group>
      <group position={[cx + w * 0.25, H, serviceZ]}>
        <mesh position={[0, 1.3, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 2.6, 2.4]} />
          <meshStandardMaterial map={plaster} roughness={0.92} />
        </mesh>
        <mesh position={[0, 2.64, 0]} castShadow>
          <boxGeometry args={[2.8, 0.08, 2.6]} />
          <meshStandardMaterial color="#9ba1a6" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.05, 1.21]}>
          <boxGeometry args={[0.95, 2.1, 0.04]} />
          <meshStandardMaterial color="#5b6168" metalness={0.5} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------------ */
/* Pitched roof: detached gable house with a flush array on one slope      */
/* ------------------------------------------------------------------------ */

export const HOUSE_WALL_H = 3.0;
const ROOF_T = 0.2; // tiles + battens + rafters
const EAVE_OVERHANG = 0.5;
export const GABLE_OVERHANG = 0.35;
const FLUSH_STANDOFF = 0.04; // roof hooks lift rails just clear of the tiles
const MIN_ROOF_PITCH_DEG = 5;
const ROW_GAP_M = 0.02;

export type PitchedHouseLayout = {
  houseW: number;
  halfDepth: number;
  rise: number;
  slopeLen: number;
  pitchDeg: number;
  /** Panel transforms in the house's local frame (array slope faces +z). */
  items: PanelItem[];
  /** Plan-view half-extent of the house incl. overhangs (any yaw). */
  radius: number;
};

/** Sizes the house around the sample array: the array sits on the
 * equator-facing slope with the configured edge setback to the ridge, eaves
 * and gable ends, and every module lies exactly on the tile plane (flush),
 * tilted at the roof pitch. */
export function pitchedHouseLayout({
  count,
  cols: colsAsked = 10,
  panelWidthM: W,
  panelLengthM: L,
  tiltDeg,
  setbackM,
}: {
  count: number;
  /** Modules per row. */
  cols?: number;
  panelWidthM: number;
  panelLengthM: number;
  tiltDeg: number;
  setbackM: number;
}): PitchedHouseLayout {
  const cols = Math.min(colsAsked, Math.max(1, count));
  const rows = Math.max(1, Math.ceil(count / cols));
  const pitchDeg = Math.max(MIN_ROOF_PITCH_DEG, Math.min(60, tiltDeg));
  const t = (pitchDeg * Math.PI) / 180;
  const margin = Math.max(0.35, setbackM);

  const arrayW = cols * W + (cols - 1) * ROW_GAP_M;
  const arraySlope = rows * L + (rows - 1) * ROW_GAP_M;
  const houseW = arrayW + 2 * margin;
  const slopeLen = arraySlope + 2 * margin;
  const halfDepth = slopeLen * Math.cos(t);
  const rise = slopeLen * Math.sin(t);

  // Bottom plane of the roof passes through the wall plate (z=halfDepth,
  // y=wallH) and the ridge (z=0). Point at slope distance s from the ridge:
  const n = new THREE.Vector3(0, Math.cos(t), Math.sin(t));
  const liftM = ROOF_T + FLUSH_STANDOFF + 0.02 + 0.035; // tiles + hooks + half frame + rail
  const q = panelQuaternion(pitchDeg, 180);

  const items: PanelItem[] = [];
  for (let r = 0; r < rows; r++) {
    const s = slopeLen - margin - L / 2 - r * (L + ROW_GAP_M);
    const base = new THREE.Vector3(0, HOUSE_WALL_H + rise - s * Math.sin(t), s * Math.cos(t));
    base.addScaledVector(n, liftM);
    for (let c = 0; c < cols && r * cols + c < count; c++) {
      const x = -arrayW / 2 + W / 2 + c * (W + ROW_GAP_M);
      items.push({ position: [x, base.y, base.z], quaternion: q, rowKey: r });
    }
  }

  return {
    houseW,
    halfDepth,
    rise,
    slopeLen,
    pitchDeg,
    items,
    radius: Math.hypot(houseW / 2 + GABLE_OVERHANG, halfDepth + EAVE_OVERHANG),
  };
}

export function PitchedRoofHouse({
  layout,
  panelWidthM,
  panelLengthM,
  azimuthCompassDeg,
}: {
  layout: PitchedHouseLayout;
  panelWidthM: number;
  panelLengthM: number;
  azimuthCompassDeg: number;
}) {
  const { houseW, halfDepth, rise, slopeLen, pitchDeg, items } = layout;
  const t = (pitchDeg * Math.PI) / 180;
  const Hw = HOUSE_WALL_H;
  const depth = 2 * halfDepth;
  // Local frame has the array slope facing +z (south); yaw it to the
  // configured azimuth. Compass bearings run clockwise seen from above,
  // three.js Y rotations run counter-clockwise, hence the sign.
  const yaw = ((180 - azimuthCompassDeg) * Math.PI) / 180;

  const plaster = useMemo(() => {
    const tex = makePlasterTexture("#ece6da");
    tex.repeat.set(houseW / 3, (Hw + rise) / 3);
    return tex;
  }, [houseW, Hw, rise]);
  useDispose(plaster);
  const tiles = useMemo(() => {
    const tex = makeRoofTileTexture();
    tex.repeat.set((houseW + 2 * GABLE_OVERHANG) / 1.2, (slopeLen + EAVE_OVERHANG) / 1.32);
    return tex;
  }, [houseW, slopeLen]);
  useDispose(tiles);
  const gravel = useMemo(() => {
    const tex = makeGravelTexture();
    tex.repeat.set(1, 3);
    return tex;
  }, []);
  useDispose(gravel);

  const gableGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-halfDepth, 0);
    shape.lineTo(halfDepth, 0);
    shape.lineTo(0, rise);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: houseW, bevelEnabled: false });
    // Extrusion runs along +Z; turn it to run along X across the house width.
    g.rotateY(Math.PI / 2);
    g.translate(-houseW / 2, Hw, 0);
    return g;
  }, [halfDepth, rise, houseW, Hw]);
  useDispose(gableGeometry);

  // Roof slabs: bottom plane passes through wall plate and ridge.
  const slabLen = slopeLen + EAVE_OVERHANG;
  const slab = (side: 1 | -1) => {
    const sc = slabLen / 2;
    const n = new THREE.Vector3(0, Math.cos(t), side * Math.sin(t));
    const pos = new THREE.Vector3(0, Hw + rise - sc * Math.sin(t), side * sc * Math.cos(t)).addScaledVector(n, ROOF_T / 2);
    return { pos: pos.toArray() as [number, number, number], rotX: side * t };
  };
  const south = slab(1);
  const north = slab(-1);

  // Eave line (outer bottom edge of each slab) for fascia + gutter.
  const eave = (side: 1 | -1) => {
    const s = slabLen;
    return new THREE.Vector3(0, Hw + rise - s * Math.sin(t), side * s * Math.cos(t));
  };
  const eaveS = eave(1);
  const eaveN = eave(-1);
  const ridgeY = Hw + rise + ROOF_T / Math.cos(t);

  const wins = useMemo<Win[]>(() => {
    const out: Win[] = [];
    const xs = spread(houseW, 2.6, 1.3);
    xs.forEach((x, i) => {
      // Door slot in the middle of the front (south) facade.
      if (i !== Math.floor(xs.length / 2)) out.push({ x, y: 1.55, z: halfDepth, w: 1.2, h: 1.3, rotY: 0 });
      out.push({ x, y: 1.55, z: -halfDepth, w: 1.1, h: 1.2, rotY: Math.PI });
    });
    for (const z of spread(depth, 3, 1.2)) {
      out.push({ x: houseW / 2, y: 1.55, z, w: 1.1, h: 1.3, rotY: Math.PI / 2 });
      out.push({ x: -houseW / 2, y: 1.55, z, w: 1.1, h: 1.3, rotY: -Math.PI / 2 });
    }
    // Small attic window high in each gable if there's room.
    if (rise > 1.6) {
      out.push({ x: houseW / 2, y: Hw + rise * 0.4, z: 0, w: 0.7, h: 0.7, rotY: Math.PI / 2 });
      out.push({ x: -houseW / 2, y: Hw + rise * 0.4, z: 0, w: 0.7, h: 0.7, rotY: -Math.PI / 2 });
    }
    return out;
  }, [houseW, halfDepth, depth, Hw, rise]);
  const xsFront = spread(houseW, 2.6, 1.3);
  const doorX = xsFront[Math.floor(xsFront.length / 2)];

  const roofW = houseW + 2 * GABLE_OVERHANG;
  // Chimney on the rear slope, poking through near the ridge.
  const chimX = houseW * 0.3;
  const chimZ = -Math.min(halfDepth * 0.35, 1.5);
  const chimBaseY = Hw + rise - Math.abs(chimZ) * Math.tan(t);
  const chimTop = ridgeY + 0.9;

  return (
    <group rotation={[0, yaw, 0]}>
      {/* Plinth + walls */}
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[houseW + 0.1, 0.4, depth + 0.1]} />
        <meshStandardMaterial color="#77736b" roughness={0.9} />
      </mesh>
      <mesh position={[0, Hw / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[houseW, Hw, depth]} />
        <meshStandardMaterial map={plaster} roughness={0.95} />
      </mesh>
      <mesh geometry={gableGeometry} castShadow receiveShadow>
        <meshStandardMaterial map={plaster} roughness={0.95} />
      </mesh>
      <Windows wins={wins} frameColor="#f4f2ee" />

      {/* Front door + step */}
      <mesh position={[doorX, 1.1, halfDepth + 0.03]} castShadow>
        <boxGeometry args={[1.0, 2.15, 0.08]} />
        <meshStandardMaterial color="#5a3b28" roughness={0.6} />
      </mesh>
      <mesh position={[doorX, 0.08, halfDepth + 0.45]} receiveShadow castShadow>
        <boxGeometry args={[1.6, 0.16, 0.9]} />
        <meshStandardMaterial color="#a8a39a" roughness={0.9} />
      </mesh>
      {/* Gravel path from the door */}
      <mesh position={[doorX, 0.012, halfDepth + 0.9 + 3]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.6, 6]} />
        <meshStandardMaterial map={gravel} roughness={1} />
      </mesh>

      {/* Roof slabs (clay tiles) */}
      <mesh position={south.pos} rotation={[south.rotX, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[roofW, ROOF_T, slabLen]} />
        <meshStandardMaterial map={tiles} roughness={0.8} />
      </mesh>
      <mesh position={north.pos} rotation={[north.rotX, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[roofW, ROOF_T, slabLen]} />
        <meshStandardMaterial map={tiles} roughness={0.8} />
      </mesh>
      {/* Ridge cap */}
      <mesh position={[0, ridgeY - 0.04, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.14, 0.14, roofW + 0.04, 16, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#7d3a26" roughness={0.75} side={THREE.DoubleSide} />
      </mesh>
      {/* Fascia boards + gutters */}
      {[eaveS, eaveN].map((e, i) => {
        const side = i === 0 ? 1 : -1;
        return (
          <group key={i}>
            <mesh position={[0, e.y + 0.05, e.z + side * 0.02]} castShadow>
              <boxGeometry args={[roofW, 0.24, 0.04]} />
              <meshStandardMaterial color="#f1efea" roughness={0.6} />
            </mesh>
            <mesh position={[0, e.y - 0.02, e.z + side * 0.1]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.07, 0.07, roofW, 12]} />
              <meshStandardMaterial color="#8e959b" metalness={0.6} roughness={0.4} />
            </mesh>
          </group>
        );
      })}
      {/* Downpipes at the front corners */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (houseW / 2 - 0.15), (eaveS.y - 0.02) / 2, halfDepth + 0.12]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, eaveS.y, 10]} />
          <meshStandardMaterial color="#8e959b" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      {/* Chimney */}
      <mesh position={[chimX, (chimBaseY + chimTop) / 2, chimZ]} castShadow receiveShadow>
        <boxGeometry args={[0.7, chimTop - chimBaseY, 0.7]} />
        <meshStandardMaterial color="#8a4d3c" roughness={0.9} />
      </mesh>
      <mesh position={[chimX, chimTop + 0.04, chimZ]} castShadow>
        <boxGeometry args={[0.85, 0.08, 0.85]} />
        <meshStandardMaterial color="#8d8a84" roughness={0.8} />
      </mesh>

      <PanelArray items={items} panelWidthM={panelWidthM} panelLengthM={panelLengthM} mounting="flush" />
    </group>
  );
}
