"use client";

import { useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { SceneControls } from "@/components/threed/SceneControls";
import * as THREE from "three";
import { PanelArray, panelQuaternion, type PanelItem } from "./PanelArray";
import { SunLight } from "./SunLight";
import { pvgisAzimuthToCompassDeg } from "@/lib/samplePanelGrid";
import { computeSunPosition } from "@/lib/sunPosition";
import { resolvePanelOrientation } from "@/lib/tracking";

const PANEL_W = 1.04;
const PANEL_L = 1.72;
const DISC_R = 1.75;
const COMPASS = [
  { label: "N", deg: 0 },
  { label: "E", deg: 90 },
  { label: "S", deg: 180 },
  { label: "W", deg: 270 },
];

/** Hour of day that loops slowly from morning to evening while tracking. */
function useDaySweep(active: boolean): number {
  const [hour, setHour] = useState(9.5);
  useEffect(() => {
    if (!active || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setHour((h) => (h >= 17.5 ? 6.5 : h + 0.035)), 50);
    return () => clearInterval(id);
  }, [active]);
  return hour;
}

/** Flat arrow on the ground pointing toward a compass bearing. */
function GroundArrow({ deg, color, double = false }: { deg: number; color: string; double?: boolean }) {
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    const tail = double ? -1.35 : 0;
    s.moveTo(-0.035, tail);
    s.lineTo(0.035, tail);
    s.lineTo(0.035, 1.15);
    s.lineTo(0.13, 1.15);
    s.lineTo(0, 1.4);
    s.lineTo(-0.13, 1.15);
    s.lineTo(-0.035, 1.15);
    s.closePath();
    return s;
  }, [double]);
  return (
    <group rotation={[0, (-deg * Math.PI) / 180, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <shapeGeometry args={[shape]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

export function OrientationScene({
  tilt,
  azimuth,
  tracking,
  latDeg,
}: {
  tilt: number;
  azimuth: number;
  tracking: 0 | 1 | 2;
  latDeg: number;
}) {
  const hour = useDaySweep(tracking !== 0);
  const compassDeg = pvgisAzimuthToCompassDeg(azimuth);
  const sun = computeSunPosition(latDeg, hour);
  const o = resolvePanelOrientation({
    tracking,
    fixedTiltDeg: tilt,
    fixedAzimuthCompassDeg: compassDeg,
    axisAzimuthCompassDeg: compassDeg,
    hourOfDay: hour,
    sunAltitudeDeg: sun.altitudeDeg,
    sunAzimuthCompassDeg: sun.azimuthCompassDeg,
  });

  const items = useMemo<PanelItem[]>(
    () => [{ position: [0, 1.15, 0], quaternion: panelQuaternion(o.tiltDeg, o.azimuthCompassDeg), rowKey: 0 }],
    [o.tiltDeg, o.azimuthCompassDeg],
  );

  // Light the panel from a steady mid-morning sun when nothing is moving.
  const light = tracking === 0 ? { altitudeDeg: 52, azimuthCompassDeg: 150 } : sun;

  return (
    <Canvas className="scene-touch" shadows dpr={[1, 2]} frameloop="demand" camera={{ position: [1.9, 3.1, 4.9], fov: 42 }}>
      <SunLight
        altitudeDeg={light.altitudeDeg}
        azimuthCompassDeg={light.azimuthCompassDeg}
        radius={2.4}
        target={[0, 0.5, 0]}
      />
      <ambientLight intensity={0.9} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[DISC_R, 72]} />
        <meshStandardMaterial color="#e9eef5" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <ringGeometry args={[DISC_R - 0.03, DISC_R, 72]} />
        <meshBasicMaterial color="#8ab8e3" />
      </mesh>
      {COMPASS.map(({ label, deg }) => {
        const a = (deg * Math.PI) / 180;
        return (
          <Html
            key={label}
            center
            position={[Math.sin(a) * (DISC_R + 0.22), 0, -Math.cos(a) * (DISC_R + 0.22)]}
            zIndexRange={[5, 0]}
            className="pointer-events-none rounded-sm bg-white/85 px-1 font-mono text-xs font-semibold text-ink-900 select-none"
          >
            {label}
          </Html>
        );
      })}
      {tracking !== 2 && <GroundArrow deg={compassDeg} color="#e28a1e" double={tracking === 1} />}
      <PanelArray
        items={items}
        panelWidthM={PANEL_W}
        panelLengthM={PANEL_L}
        mounting={tracking === 0 ? "ground" : "tracker"}
      />
      <SceneControls
        target={[0, 0.5, 0]}
        enablePan={false}
        enableZoom={false}
        minPolarAngle={0.2}
        maxPolarAngle={Math.PI * 0.47}
      />
    </Canvas>
  );
}
