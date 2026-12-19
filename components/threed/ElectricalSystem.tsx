"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { ElectricalRoutes, P3 } from "@/lib/electricalRoutes";
import { Instanced, composeMatrix } from "./Instanced";
import { InverterSkid } from "./Surroundings";

const STRING_COLORS = ["#ff5a4f", "#35c46a", "#38a8ff", "#ff9f2e", "#c77dff", "#ffe04a"];
const MINUS_COLOR = "#22282f";
const AC_COLOR = "#12cfc0";
const UP = new THREE.Vector3(0, 1, 0);

const stringColor = (k: number) => STRING_COLORS[k % STRING_COLORS.length];

/* ------------------------------------------------------------------------ */
/* Cables                                                                   */
/* ------------------------------------------------------------------------ */

type Cable = { points: P3[]; color: string; radius: number };

/** Polylines as instanced cylinders with ball joints, so trackers can move
 * them every frame without rebuilding geometry. */
function Cables({ cables }: { cables: Cable[] }) {
  const { rods, rodColors, joints, jointColors } = useMemo(() => {
    const rods: THREE.Matrix4[] = [];
    const rodColors: THREE.Color[] = [];
    const joints: THREE.Matrix4[] = [];
    const jointColors: THREE.Color[] = [];
    for (const { points, color, radius } of cables) {
      const c = new THREE.Color(color);
      points.forEach((p, i) => {
        joints.push(composeMatrix(p, null, [radius, radius, radius]));
        jointColors.push(c);
        if (i === 0) return;
        const a = new THREE.Vector3(...points[i - 1]);
        const b = new THREE.Vector3(...p);
        const dir = b.clone().sub(a);
        const len = Math.max(dir.length(), 1e-4);
        const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.divideScalar(len));
        rods.push(composeMatrix(a.add(b).multiplyScalar(0.5), q, [radius, len, radius]));
        rodColors.push(c);
      });
    }
    return { rods, rodColors, joints, jointColors };
  }, [cables]);

  return (
    <group>
      <Instanced matrices={rods} colors={rodColors} receiveShadow={false}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshStandardMaterial roughness={0.5} />
      </Instanced>
      <Instanced matrices={joints} colors={jointColors} castShadow={false} receiveShadow={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial roughness={0.5} />
      </Instanced>
    </group>
  );
}

const DOT_SPACING_M = 1.1;
const DOT_SPEED_MS = 2.4;

/** Dots travelling towards the grid, at a speed set by the live power. */
function FlowDots({ paths, flow, radius }: { paths: P3[][]; flow: number; radius: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const travelled = useRef(0);

  const tracks = useMemo(
    () =>
      paths.map((path) => {
        const pts = path.map((p) => new THREE.Vector3(...p));
        const ends = [0];
        for (let i = 1; i < pts.length; i++) ends.push(ends[i - 1] + pts[i].distanceTo(pts[i - 1]));
        const total = ends[ends.length - 1];
        return { pts, ends, total, dots: Math.max(1, Math.floor(total / DOT_SPACING_M)) };
      }),
    [paths],
  );
  const count = tracks.reduce((n, t) => n + t.dots, 0);

  useFrame((_, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    travelled.current += Math.min(dt, 0.1) * DOT_SPEED_MS * (0.2 + 0.8 * flow);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    let n = 0;
    for (const t of tracks) {
      for (let d = 0; d < t.dots; d++) {
        const s = (travelled.current + (d * t.total) / t.dots) % t.total;
        let i = 1;
        while (i < t.ends.length - 1 && t.ends[i] < s) i++;
        const len = t.ends[i] - t.ends[i - 1];
        p.lerpVectors(t.pts[i - 1], t.pts[i], len > 0 ? (s - t.ends[i - 1]) / len : 0);
        mesh.setMatrixAt(n++, m.makeTranslation(p));
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (flow <= 0 || count === 0) return null;
  return (
    <instancedMesh key={count} ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[radius, 10, 8]} />
      <meshBasicMaterial color="#fffbe0" toneMapped={false} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------------ */
/* Equipment                                                                */
/* ------------------------------------------------------------------------ */

function Box({ pos, size, color, metal = 0.2 }: { pos: P3; size: P3; color: string; metal?: number }) {
  return (
    <mesh position={pos} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} metalness={metal} roughness={0.5} />
    </mesh>
  );
}

/** A string inverter on a stand or wall, or a floor-standing central unit. */
function Inverter({ place, central, on }: { place: ElectricalRoutes["inverter"]; central: boolean; on: boolean }) {
  const [x, y, z] = place.pos;
  const led = <meshBasicMaterial color={on ? "#3dff7c" : "#5b2b2b"} toneMapped={false} />;
  if (central && !place.onWall) {
    return (
      <group position={[x, place.floorY, z]} rotation={[0, place.rotY, 0]}>
        <Box pos={[0, 0.06, 0]} size={[2, 0.12, 1]} color="#b3aea4" />
        <Box pos={[0, 1.07, 0]} size={[1.8, 1.9, 0.8]} color="#e7e9ea" />
        {[-0.45, 0.45].map((dx) => (
          <Box key={dx} pos={[dx, 1.07, 0.41]} size={[0.82, 1.75, 0.02]} color="#d0d5d9" />
        ))}
        <Box pos={[-0.45, 1.5, 0.43]} size={[0.4, 0.25, 0.02]} color="#1d2c3a" />
        <mesh position={[0.2, 1.5, 0.43]}>
          <sphereGeometry args={[0.04, 10, 8]} />
          {led}
        </mesh>
      </group>
    );
  }
  return (
    <group position={[x, y, z]} rotation={[0, place.rotY, 0]}>
      <Box pos={[0, 0, 0]} size={[0.62, 0.72, 0.24]} color="#eef0f1" />
      <Box pos={[0, -0.28, 0.005]} size={[0.625, 0.16, 0.245]} color="#e28a1e" />
      <Box pos={[0, 0.12, 0.125]} size={[0.24, 0.14, 0.01]} color="#1d2c3a" />
      <mesh position={[0.22, 0.12, 0.13]}>
        <sphereGeometry args={[0.022, 10, 8]} />
        {led}
      </mesh>
      {!place.onWall &&
        [-0.25, 0.25].map((dx) => (
          <Box
            key={dx}
            pos={[dx, (place.floorY - y + 0.36) / 2, -0.15]}
            size={[0.05, y - place.floorY + 0.36, 0.05]}
            color="#9aa0a6"
            metal={0.65}
          />
        ))}
    </group>
  );
}

function Meter({ place }: { place: ElectricalRoutes["grid"] }) {
  const [x, y, z] = place.pos;
  return (
    <group position={[x, y, z]} rotation={[0, place.rotY, 0]}>
      <Box pos={[0, 0, 0]} size={[0.42, 0.58, 0.18]} color="#c9ced2" />
      <mesh position={[0, 0.08, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.05, 20]} />
        <meshStandardMaterial color="#22313f" roughness={0.15} />
      </mesh>
      {!place.onWall && (
        <Box pos={[0, (place.floorY - y) / 2, -0.11]} size={[0.1, y - place.floorY, 0.05]} color="#9aa0a6" metal={0.6} />
      )}
    </group>
  );
}

const LINE_SPAN_M = 18;

/** Pole with a crossarm, and the line leaving towards a second one. */
function PoleLine({ pole }: { pole: ElectricalRoutes["pole"] }) {
  const [x, y0, z] = pole.base;
  const h = pole.topY - y0 + 0.3;
  const farX = x + pole.out * LINE_SPAN_M;
  const wires = useMemo<Cable[]>(
    () =>
      [-0.7, 0, 0.7].map((dz) => ({
        color: "#3a4148",
        radius: 0.012,
        points: Array.from({ length: 13 }, (_, i): P3 => {
          const t = i / 12;
          return [x + (farX - x) * t, pole.topY + 0.22 - 4 * 0.7 * t * (1 - t), z + dz];
        }),
      })),
    [x, farX, z, pole.topY],
  );
  return (
    <group>
      {[x, farX].map((px) => (
        <group key={px} position={[px, y0, z]}>
          <mesh position={[0, h / 2, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.15, h, 12]} />
            <meshStandardMaterial color="#8c8a84" roughness={0.9} />
          </mesh>
          <Box pos={[0, h - 0.25, 0]} size={[0.1, 0.1, 1.7]} color="#6b5a45" />
          {[-0.7, 0, 0.7].map((dz) => (
            <mesh key={dz} position={[0, h - 0.12, dz]}>
              <cylinderGeometry args={[0.04, 0.06, 0.16, 10]} />
              <meshStandardMaterial color="#6d3b2a" roughness={0.3} />
            </mesh>
          ))}
        </group>
      ))}
      <Cables cables={wires} />
    </group>
  );
}

/** Numbered marker; the key below the 3D view explains the numbers. */
function Marker({ at, n }: { at: P3; n: number }) {
  return (
    <Html position={at} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
      <div
        aria-hidden
        className="flex size-5 -translate-y-4 items-center justify-center rounded-full border-2 border-white bg-ink-900 font-mono text-[10px] font-semibold text-white shadow-draft"
      >
        {n}
      </div>
    </Html>
  );
}

/* ------------------------------------------------------------------------ */
/* Assemblies                                                               */
/* ------------------------------------------------------------------------ */

type SideProps = {
  routes: ElectricalRoutes;
  /** Live power as a share of the inverter's rating, 0 when it is off. */
  flow: number;
  /** Shows the numbered markers. */
  markers: boolean;
};

/** Modules, strings and the inverter. On water this floats with the array. */
export function DcSide({
  routes,
  flow,
  markers,
  terminals,
  central,
}: SideProps & { terminals: P3[][]; central: boolean }) {
  const cables = useMemo<Cable[]>(
    () =>
      routes.strings.flatMap((s, k) => [
        { points: s.minus, color: MINUS_COLOR, radius: 0.02 },
        { points: s.plus, color: stringColor(k), radius: 0.026 },
      ]),
    [routes],
  );
  const paths = useMemo(() => routes.strings.map((s) => s.plus), [routes]);
  const { inverter, waterCable } = routes;
  const invTop: P3 = [inverter.pos[0], inverter.pos[1] + (central && !inverter.onWall ? 1.2 : 0.5), inverter.pos[2]];

  return (
    <group>
      <Cables cables={cables} />
      <FlowDots paths={paths} flow={flow} radius={0.05} />
      {waterCable && (
        <Box pos={[inverter.pos[0], 0.06, inverter.pos[2]]} size={[2.3, 0.2, 2.6]} color="#d3d8da" metal={0} />
      )}
      <Inverter place={inverter} central={central} on={flow > 0} />
      {markers && (
        <>
          <Marker at={terminals[0][terminals[0].length - 1]} n={1} />
          {terminals.map((t, k) => (
            <Marker key={k} at={t[Math.floor(t.length / 2)]} n={2} />
          ))}
          <Marker at={invTop} n={3} />
        </>
      )}
    </group>
  );
}

/** AC cable, meter or transformer, and the grid line. */
export function GridSide({ routes, flow, markers }: SideProps) {
  const { ac, feed, grid, pole, waterCable } = routes;
  const cables = useMemo<Cable[]>(
    () => [
      { points: ac, color: AC_COLOR, radius: 0.045 },
      { points: feed, color: AC_COLOR, radius: 0.04 },
    ],
    [ac, feed],
  );
  const paths = useMemo(() => [ac, feed], [ac, feed]);
  const floats = useMemo(() => {
    if (!waterCable) return [];
    const { x0, x1, z } = waterCable;
    const n = Math.max(1, Math.round((x1 - x0) / 1.2));
    return Array.from({ length: n + 1 }, (_, i) => composeMatrix([x0 + ((x1 - x0) * i) / n, 0.04, z], null));
  }, [waterCable]);
  const markerAt: P3 = [grid.pos[0], grid.pos[1] + (grid.kind === "transformer" ? 2.8 : 0.5), grid.pos[2]];

  return (
    <group>
      <Cables cables={cables} />
      <FlowDots paths={paths} flow={flow} radius={0.075} />
      <Instanced matrices={floats}>
        <boxGeometry args={[0.5, 0.18, 0.4]} />
        <meshStandardMaterial color="#f08a24" roughness={0.5} />
      </Instanced>
      {grid.kind === "transformer" ? <InverterSkid position={grid.pos} rotY={grid.rotY} /> : <Meter place={grid} />}
      <PoleLine pole={pole} />
      {markers && <Marker at={markerAt} n={4} />}
    </group>
  );
}
