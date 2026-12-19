"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { sunDirectionVector } from "@/lib/sunLighting";
import { mulberry32 } from "./textures";

const ZENITH = new THREE.Color("#0b1530");
const STAR_COUNT = 900;

/** Stars, moon and a navy dome that fade in over the procedural daytime sky,
 * which turns black once the sun is down. */
export function NightSky({
  radius,
  night,
  horizon,
  moon,
}: {
  radius: number;
  /** 0 = day, 1 = full night. */
  night: number;
  horizon: string;
  moon: { altitudeDeg: number; azimuthCompassDeg: number };
}) {
  const dome = useMemo(() => {
    const g = new THREE.SphereGeometry(radius, 32, 24);
    const pos = g.attributes.position;
    const low = new THREE.Color(horizon);
    const c = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      c.copy(low).lerp(ZENITH, Math.pow(Math.max(0, pos.getY(i) / radius), 0.6));
      c.toArray(colors, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, [radius, horizon]);
  const stars = useMemo(() => {
    const rnd = mulberry32(42);
    const xyz = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const y = 0.03 + 0.97 * rnd();
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - y * y);
      xyz.set([Math.cos(a) * r, y, Math.sin(a) * r].map((v) => v * radius * 0.97), i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(xyz, 3));
    return g;
  }, [radius]);
  useEffect(() => () => dome.dispose(), [dome]);
  useEffect(() => () => stars.dispose(), [stars]);

  if (night <= 0) return null;
  const [mx, my, mz] = sunDirectionVector(moon.altitudeDeg, moon.azimuthCompassDeg);
  const d = radius * 0.94;
  return (
    <group>
      <mesh geometry={dome} renderOrder={-3}>
        <meshBasicMaterial
          vertexColors
          side={THREE.BackSide}
          transparent
          opacity={night}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>
      <points geometry={stars} renderOrder={-2}>
        <pointsMaterial
          color="#dfe8ff"
          size={1.8}
          sizeAttenuation={false}
          transparent
          opacity={night * 0.85}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </points>
      {/* Halo and disc */}
      {[
        { r: 0.05, o: 0.12 },
        { r: 0.022, o: 1 },
      ].map(({ r, o }) => (
        <mesh key={r} position={[mx * d, my * d, mz * d]} renderOrder={-1}>
          <sphereGeometry args={[radius * r, 24, 16]} />
          <meshBasicMaterial
            color="#eef3ff"
            transparent
            opacity={night * o}
            depthWrite={false}
            fog={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}
