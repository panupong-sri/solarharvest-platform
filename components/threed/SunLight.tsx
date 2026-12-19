"use client";

import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import {
  sunColorFromAltitude,
  sunIntensityFromAltitude,
  ambientIntensityFromAltitude,
  sunDirectionVector,
  isMoonlit,
  moonPosition,
  nightFactor,
  twilightFill,
} from "@/lib/sunLighting";

/** Shadow-casting directional sun positioned/colored/intensity-scaled from
 * the solar altitude/azimuth for the current time-of-day slider value. The
 * visible sun disc comes from the procedural `<Sky>` in `Scene.tsx`. The
 * shadow frustum is fitted to `radius` around `target`. */
export function SunLight({
  altitudeDeg,
  azimuthCompassDeg,
  radius,
  target,
}: {
  altitudeDeg: number;
  azimuthCompassDeg: number;
  radius: number;
  target: [number, number, number];
}) {
  // One shadow light serves as sun by day and moon by night. Both are dark at
  // the handover, so the jump across the sky is never seen.
  const moonlit = isMoonlit(altitudeDeg);
  const night = nightFactor(altitudeDeg);
  const source = moonlit ? moonPosition(altitudeDeg, azimuthCompassDeg) : { altitudeDeg, azimuthCompassDeg };
  const [dx, dy, dz] = sunDirectionVector(source.altitudeDeg, source.azimuthCompassDeg);
  const dist = radius * 3;
  // Keep the light above the horizon so low-sun shadows stay finite.
  const y = Math.max(dy, 0.06);
  const position: [number, number, number] = [target[0] + dx * dist, target[1] + y * dist, target[2] + dz * dist];
  const color = moonlit ? "#a9c4ff" : sunColorFromAltitude(altitudeDeg);
  const intensity = moonlit ? night * 2 : sunIntensityFromAltitude(altitudeDeg) * 2.2;
  const fill = twilightFill(altitudeDeg);
  // Dusty mauve at dusk and dawn, blue at night.
  const fillSky = new THREE.Color("#c9a9b4").lerp(new THREE.Color("#8fb0ea"), night);
  const fillGround = new THREE.Color("#5a4a48").lerp(new THREE.Color("#2c3650"), night);
  const ambient = ambientIntensityFromAltitude(altitudeDeg);

  // The light's target isn't part of the scene graph, so its world matrix
  // must be refreshed by hand whenever it moves.
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const [tx, ty, tz] = target;
  useLayoutEffect(() => {
    const light = lightRef.current;
    if (!light) return;
    light.target.position.set(tx, ty, tz);
    light.target.updateMatrixWorld();
  }, [tx, ty, tz]);

  return (
    <>
      <directionalLight
        ref={lightRef}
        position={position}
        color={color}
        intensity={intensity}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-radius * 1.15}
        shadow-camera-right={radius * 1.15}
        shadow-camera-top={radius * 1.15}
        shadow-camera-bottom={-radius * 1.15}
        shadow-camera-near={0.5}
        shadow-camera-far={dist * 2.5}
        shadow-bias={-0.0002}
        shadow-normalBias={0.03}
      />
      <hemisphereLight args={["#cfe0f0", "#6b5a42", ambient * 0.95]} />
      <hemisphereLight args={[fillSky, fillGround, fill * (2 - 1.25 * night)]} />
    </>
  );
}
