"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Instanced, composeMatrix } from "./Instanced";
import { makeChainLinkTexture, makeGrassTexture, makeGravelTexture, mulberry32 } from "./textures";

export type PlanRect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Large grass ground plane that dissolves into the fog at the horizon. */
export function GrassGround({ radius, y = 0 }: { radius: number; y?: number }) {
  const grass = useMemo(() => {
    const t = makeGrassTexture();
    t.repeat.set(radius / 3, radius / 3);
    return t;
  }, [radius]);
  useEffect(() => () => grass.dispose(), [grass]);
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[radius, 64]} />
      <meshStandardMaterial map={grass} roughness={1} />
    </mesh>
  );
}

/** A gravel strip lying on the ground (access roads, maintenance paths). */
export function GravelStrip({ rect, y = 0.01 }: { rect: PlanRect; y?: number }) {
  const w = rect.maxX - rect.minX;
  const d = rect.maxZ - rect.minZ;
  const gravel = useMemo(() => {
    const t = makeGravelTexture();
    t.repeat.set(w / 2.5, d / 2.5);
    return t;
  }, [w, d]);
  useEffect(() => () => gravel.dispose(), [gravel]);
  return (
    <mesh position={[(rect.minX + rect.maxX) / 2, y, (rect.minZ + rect.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial map={gravel} roughness={1} />
    </mesh>
  );
}

/** Low-poly deciduous/conifer trees scattered in an annulus around the site,
 * kept clear of the given plan rectangles. Deterministic per seed. */
export function Trees({
  center,
  innerRadius,
  outerRadius,
  count,
  avoid,
  seed = 1,
  y = 0,
}: {
  center: [number, number];
  innerRadius: number;
  outerRadius: number;
  count: number;
  avoid: PlanRect[];
  seed?: number;
  y?: number;
}) {
  const data = useMemo(() => {
    const rnd = mulberry32(seed);
    const trunks: THREE.Matrix4[] = [];
    const crowns: THREE.Matrix4[] = [];
    const crownColors: THREE.Color[] = [];
    const cones: THREE.Matrix4[] = [];
    const coneColors: THREE.Color[] = [];
    const greens = ["#4d6b34", "#5b7a3b", "#3f5e2e", "#6b8645", "#4a6a3f"];
    let tries = 0;
    let placed = 0;
    while (placed < count && tries < count * 20) {
      tries++;
      const a = rnd() * Math.PI * 2;
      const r = innerRadius + Math.sqrt(rnd()) * (outerRadius - innerRadius);
      const x = center[0] + Math.cos(a) * r;
      const z = center[1] + Math.sin(a) * r;
      if (avoid.some((b) => x > b.minX - 2 && x < b.maxX + 2 && z > b.minZ - 2 && z < b.maxZ + 2)) continue;
      const h = 3.5 + rnd() * 4;
      const conifer = rnd() < 0.3;
      trunks.push(composeMatrix([x, y + (h * 0.45) / 2, z], null, [1, h * 0.45, 1]));
      const col = new THREE.Color(greens[Math.floor(rnd() * greens.length)]).offsetHSL(0, 0, (rnd() - 0.5) * 0.06);
      if (conifer) {
        cones.push(composeMatrix([x, y + h * 0.3 + (h * 0.8) / 2, z], null, [h * 0.28, h * 0.8, h * 0.28]));
        coneColors.push(col.clone().offsetHSL(0.02, 0, -0.05));
      } else {
        const s = h * (0.32 + rnd() * 0.1);
        const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(), rnd() * 3, rnd()));
        crowns.push(composeMatrix([x, y + h * 0.62, z], rot, [s, s * (0.85 + rnd() * 0.3), s]));
        crownColors.push(col);
        // A second, smaller lobe breaks up the silhouette.
        const s2 = s * 0.7;
        crowns.push(composeMatrix([x + (rnd() - 0.5) * s * 0.8, y + h * 0.8, z + (rnd() - 0.5) * s * 0.8], rot, [s2, s2, s2]));
        crownColors.push(col.clone().offsetHSL(0, 0, 0.04));
      }
      placed++;
    }
    return { trunks, crowns, crownColors, cones, coneColors };
  }, [center, innerRadius, outerRadius, count, avoid, seed, y]);

  // Trees sit outside the sun's fitted shadow frustum, where their shadows
  // would be clipped into floating blobs — so they don't cast any.
  return (
    <group>
      <Instanced matrices={data.trunks} castShadow={false}>
        <cylinderGeometry args={[0.1, 0.16, 1, 7]} />
        <meshStandardMaterial color="#5a4632" roughness={1} />
      </Instanced>
      <Instanced matrices={data.crowns} colors={data.crownColors} castShadow={false}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.95} flatShading />
      </Instanced>
      <Instanced matrices={data.cones} colors={data.coneColors} castShadow={false}>
        <coneGeometry args={[1, 1, 8]} />
        <meshStandardMaterial roughness={0.95} flatShading />
      </Instanced>
    </group>
  );
}

const FENCE_H = 2.0;
const FENCE_POST_SPACING = 2.5;

/** Chain-link security fence with galvanised posts around a plan rectangle. */
export function Fence({ rect }: { rect: PlanRect }) {
  const w = rect.maxX - rect.minX;
  const d = rect.maxZ - rect.minZ;
  const mesh = useMemo(() => makeChainLinkTexture(), []);
  const meshX = useMemo(() => {
    const t = mesh.clone();
    t.repeat.set(w / 0.12, FENCE_H / 0.12);
    t.needsUpdate = true;
    return t;
  }, [mesh, w]);
  const meshZ = useMemo(() => {
    const t = mesh.clone();
    t.repeat.set(d / 0.12, FENCE_H / 0.12);
    t.needsUpdate = true;
    return t;
  }, [mesh, d]);
  useEffect(
    () => () => {
      mesh.dispose();
      meshX.dispose();
      meshZ.dispose();
    },
    [mesh, meshX, meshZ]
  );

  const posts = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    const along = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(len / FENCE_POST_SPACING));
      for (let i = 0; i < n; i++) {
        const t = i / n;
        out.push(composeMatrix([x0 + (x1 - x0) * t, FENCE_H / 2 + 0.05, z0 + (z1 - z0) * t], null));
      }
    };
    along(rect.minX, rect.maxZ, rect.maxX, rect.maxZ);
    along(rect.maxX, rect.maxZ, rect.maxX, rect.minZ);
    along(rect.maxX, rect.minZ, rect.minX, rect.minZ);
    along(rect.minX, rect.minZ, rect.minX, rect.maxZ);
    return out;
  }, [rect]);

  const cx = (rect.minX + rect.maxX) / 2;
  const cz = (rect.minZ + rect.maxZ) / 2;
  const sides: { pos: [number, number, number]; rotY: number; len: number; map: THREE.Texture }[] = [
    { pos: [cx, FENCE_H / 2, rect.maxZ], rotY: 0, len: w, map: meshX },
    { pos: [cx, FENCE_H / 2, rect.minZ], rotY: 0, len: w, map: meshX },
    { pos: [rect.maxX, FENCE_H / 2, cz], rotY: Math.PI / 2, len: d, map: meshZ },
    { pos: [rect.minX, FENCE_H / 2, cz], rotY: Math.PI / 2, len: d, map: meshZ },
  ];

  return (
    <group>
      <Instanced matrices={posts}>
        <cylinderGeometry args={[0.035, 0.035, FENCE_H + 0.1, 8]} />
        <meshStandardMaterial color="#a4abb1" metalness={0.7} roughness={0.4} />
      </Instanced>
      {sides.map((s, i) => (
        <group key={i} position={s.pos} rotation={[0, s.rotY, 0]}>
          <mesh castShadow>
            <planeGeometry args={[s.len, FENCE_H]} />
            <meshStandardMaterial map={s.map} alphaTest={0.4} side={THREE.DoubleSide} metalness={0.5} roughness={0.5} />
          </mesh>
          {/* Top rail */}
          <mesh position={[0, FENCE_H / 2, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.025, 0.025, s.len, 8]} />
            <meshStandardMaterial color="#a4abb1" metalness={0.7} roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Containerised inverter / MV transformer skid on a concrete pad. */
export function InverterSkid({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.1, 0]} receiveShadow castShadow>
        <boxGeometry args={[3.6, 0.2, 2.2]} />
        <meshStandardMaterial color="#b3aea4" roughness={0.95} />
      </mesh>
      <mesh position={[0, 1.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.0, 2.3, 1.6]} />
        <meshStandardMaterial color="#e7e9ea" metalness={0.3} roughness={0.5} />
      </mesh>
      {[-0.75, 0.75].map((x) => (
        <mesh key={x} position={[x, 1.25, 0.81]}>
          <boxGeometry args={[1.1, 1.9, 0.02]} />
          <meshStandardMaterial color="#d3d6d8" metalness={0.3} roughness={0.5} />
        </mesh>
      ))}
      {/* Louvres */}
      <mesh position={[0, 1.95, -0.81]}>
        <boxGeometry args={[2.2, 0.5, 0.02]} />
        <meshStandardMaterial color="#8f969c" roughness={0.6} />
      </mesh>
      {/* Hazard label */}
      <mesh position={[0.75, 1.9, 0.825]}>
        <planeGeometry args={[0.25, 0.25]} />
        <meshStandardMaterial color="#f2c200" roughness={0.6} />
      </mesh>
    </group>
  );
}
