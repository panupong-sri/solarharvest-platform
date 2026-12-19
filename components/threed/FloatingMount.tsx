"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { GroundBounds, ScenePanelPosition } from "@/lib/samplePanelGrid";
import { Instanced, composeMatrix } from "./Instanced";
import { panelQuaternion } from "./PanelArray";
import { makeGrassTexture, makeWaterNormalTexture } from "./textures";

/** Top of the HDPE main floats — the modules' short struts stand on this. */
export const FPV_DECK_Y = 0.3;
const WALK_CELL_M = 0.62;
const WALK_FLOAT_M = 0.56;

/* ------------------------------------------------------------------------ */
/* Water body + shoreline                                                   */
/* ------------------------------------------------------------------------ */

export function WaterSurface({ radius, farRadius }: { radius: number; farRadius: number }) {
  const normalMap = useMemo(() => {
    const t = makeWaterNormalTexture();
    t.repeat.set((radius * 2) / 16, (radius * 2) / 16);
    return t;
  }, [radius]);
  const detailMap = useMemo(() => {
    const t = makeWaterNormalTexture(99);
    t.repeat.set((radius * 2) / 5.5, (radius * 2) / 5.5);
    return t;
  }, [radius]);
  const grass = useMemo(() => {
    const t = makeGrassTexture(13);
    t.repeat.set(farRadius / 3, farRadius / 3);
    return t;
  }, [farRadius]);
  useEffect(
    () => () => {
      normalMap.dispose();
      detailMap.dispose();
      grass.dispose();
    },
    [normalMap, detailMap, grass]
  );

  const waterRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const rippleRef = useRef<THREE.MeshPhysicalMaterial>(null);
  // Scroll the two wave normal layers in different directions so the
  // surface keeps moving without an obvious repeat.
  useFrame((_, dt) => {
    const a = waterRef.current?.normalMap;
    const b = rippleRef.current?.normalMap;
    if (a) a.offset.set(a.offset.x + dt * 0.012, a.offset.y + dt * 0.007);
    if (b) b.offset.set(b.offset.x - dt * 0.02, b.offset.y + dt * 0.015);
  });

  return (
    <group>
      {/* Deep body: large-scale swell */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        {/* Out to where the bank meets the water line, so no gap shows. */}
        <circleGeometry args={[radius + 1.1, 96]} />
        <meshPhysicalMaterial
          ref={waterRef}
          color="#1f4f5e"
          roughness={0.06}
          metalness={0}
          ior={1.333}
          specularIntensity={1}
          normalMap={normalMap}
          normalScale={[0.22, 0.22]}
          envMapIntensity={1.15}
        />
      </mesh>
      {/* Thin transparent ripple layer for fine-scale sparkle */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
        <circleGeometry args={[radius + 1.1, 96]} />
        <meshPhysicalMaterial
          ref={rippleRef}
          color="#2d6676"
          transparent
          opacity={0.35}
          depthWrite={false}
          roughness={0.03}
          normalMap={detailMap}
          normalScale={[0.18, 0.18]}
          envMapIntensity={1}
        />
      </mesh>
      {/* Muddy bank sloping up to the shore */}
      <mesh position={[0, -0.35, 0]}>
        <cylinderGeometry args={[radius + 1.6, radius - 0.6, 1.3, 96, 1, true]} />
        <meshStandardMaterial color="#7a6b52" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      {/* Land beyond the shoreline */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.3, 0]} receiveShadow>
        <ringGeometry args={[radius + 1.6, farRadius, 96, 1]} />
        <meshStandardMaterial map={grass} roughness={1} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------------ */
/* Pontoon platform                                                         */
/* ------------------------------------------------------------------------ */

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Hydrelio-style HDPE float platform: one tilted main float under every
 * module, a lattice of square walkway floats filling the rest of the array
 * bounds, a perimeter walkway, and mooring lines to anchor buoys. */
export function FloatingMount({
  panels,
  groundBounds,
  panelWidthM: W,
  panelLengthM: L,
  tiltDeg,
}: {
  panels: ScenePanelPosition[];
  groundBounds: GroundBounds;
  panelWidthM: number;
  panelLengthM: number;
  tiltDeg: number;
}) {
  const mainGeom = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.08), []);
  const walkGeom = useMemo(() => new RoundedBoxGeometry(WALK_FLOAT_M, 0.2, WALK_FLOAT_M, 2, 0.05), []);
  useEffect(
    () => () => {
      mainGeom.dispose();
      walkGeom.dispose();
    },
    [mainGeom, walkGeom]
  );

  const { mains, walks, lines, buoys } = useMemo(() => {
    const t = (tiltDeg * Math.PI) / 180;
    const footDepth = L * Math.cos(t) * 0.85;
    const mainH = 0.26;
    const mains: THREE.Matrix4[] = [];
    const occupied: Rect[] = [];

    for (const p of panels) {
      const yawQ = panelQuaternion(0, p.azimuthCompassDeg);
      mains.push(composeMatrix([p.x, FPV_DECK_Y - mainH / 2, -p.y], yawQ, [W * 0.94, mainH, footDepth]));
      // Plan-view AABB of this float (azimuth is 0/90/180/270 in practice).
      const along = Math.abs(Math.cos((p.azimuthCompassDeg * Math.PI) / 180));
      const hx = along > 0.5 ? W / 2 : footDepth / 2;
      const hz = along > 0.5 ? footDepth / 2 : W / 2;
      occupied.push({ minX: p.x - hx - 0.05, maxX: p.x + hx + 0.05, minZ: -p.y - hz - 0.05, maxZ: -p.y + hz + 0.05 });
    }

    const walks: THREE.Matrix4[] = [];
    const { minX, maxX, minY, maxY } = groundBounds;
    const nx = Math.max(1, Math.floor((maxX - minX) / WALK_CELL_M));
    const nz = Math.max(1, Math.floor((maxY - minY) / WALK_CELL_M));
    const x0 = (minX + maxX) / 2 - ((nx - 1) * WALK_CELL_M) / 2;
    const z0 = -(minY + maxY) / 2 - ((nz - 1) * WALK_CELL_M) / 2;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const x = x0 + i * WALK_CELL_M;
        const z = z0 + j * WALK_CELL_M;
        const blocked = occupied.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
        if (!blocked) walks.push(composeMatrix([x, 0.06, z], null));
      }
    }

    // Mooring: from each platform corner out and down to an anchor buoy.
    const lines: THREE.Matrix4[] = [];
    const buoys: THREE.Matrix4[] = [];
    const corners: [number, number, number, number][] = [
      [minX, -minY, -1, 1],
      [maxX, -minY, 1, 1],
      [maxX, -maxY, 1, -1],
      [minX, -maxY, -1, -1],
    ];
    const reach = 3.2;
    for (const [cx, cz, sx, sz] of corners) {
      const a = new THREE.Vector3(cx, 0.08, cz);
      const b = new THREE.Vector3(cx + sx * reach, 0.02, cz + sz * reach);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const dir = b.clone().sub(a);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      lines.push(composeMatrix(mid, q, [1, dir.length(), 1]));
      buoys.push(composeMatrix(b, null));
    }
    return { mains, walks, lines, buoys };
  }, [panels, groundBounds, W, L, tiltDeg]);

  return (
    <group>
      <Instanced matrices={mains}>
        <primitive object={mainGeom} attach="geometry" />
        <meshStandardMaterial color="#e9ecec" roughness={0.55} />
      </Instanced>
      <Instanced matrices={walks}>
        <primitive object={walkGeom} attach="geometry" />
        <meshStandardMaterial color="#d3d8da" roughness={0.65} />
      </Instanced>
      <Instanced matrices={lines} castShadow={false}>
        <cylinderGeometry args={[0.015, 0.015, 1, 6]} />
        <meshStandardMaterial color="#2f3336" roughness={0.8} />
      </Instanced>
      <Instanced matrices={buoys}>
        <sphereGeometry args={[0.22, 16, 12]} />
        <meshStandardMaterial color="#f08a24" roughness={0.45} />
      </Instanced>
    </group>
  );
}

/** Gentle heave so the platform reads as floating. */
export function Bob({ children, amplitude = 0.018 }: { children: ReactNode; amplitude?: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = clock.elapsedTime;
    g.position.y = amplitude * Math.sin(t * 0.9);
    g.rotation.x = 0.0025 * Math.sin(t * 0.7 + 1.1);
    g.rotation.z = 0.002 * Math.sin(t * 0.6);
  });
  return <group ref={ref}>{children}</group>;
}
