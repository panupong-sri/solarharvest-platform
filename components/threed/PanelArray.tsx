"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Instanced, composeMatrix } from "./Instanced";
import { makeCellTexture } from "./textures";

/** How the modules are held up — drives which racking parts are drawn.
 * - `ground`: driven steel posts + rafters (fixed-tilt farm table)
 * - `tracker`: one post per bay under the rotation axis
 * - `ballast`: short legs standing on concrete ballast blocks (flat roof)
 * - `float`: short struts from the pontoon deck (floating PV)
 * - `flush`: rails only, laid directly on a pitched roof */
export type Mounting = "ground" | "tracker" | "ballast" | "flush" | "float";

export type PanelItem = {
  position: [number, number, number];
  quaternion: THREE.Quaternion;
  /** Items sharing a key are one continuous row (used to place posts at
   * every second module seam rather than under every module). */
  rowKey: number;
};

const FRAME_T = 0.04;
const FRAME_INSET = 0.018;
const RAIL_T = 0.035;
const POST_W = 0.07;

/** Rotation aligning a flat panel (local +Y normal, local X = width/hinge
 * axis, local Z = length axis running up-slope) to the given physical
 * tilt/compass-azimuth, via ENU basis vectors converted to three.js's Y-up
 * frame (x=east, y=up, z=-north). */
export function panelQuaternion(tiltDeg: number, azimuthCompassDeg: number): THREE.Quaternion {
  const tilt = (tiltDeg * Math.PI) / 180;
  const az = (azimuthCompassDeg * Math.PI) / 180;
  const sinT = Math.sin(tilt);
  const cosT = Math.cos(tilt);
  const sinA = Math.sin(az);
  const cosA = Math.cos(az);

  const w = new THREE.Vector3(cosA, 0, sinA);
  const normal = new THREE.Vector3(sinT * sinA, cosT, -sinT * cosA);
  const l = new THREE.Vector3(-cosT * sinA, sinT, cosT * cosA);

  const m = new THREE.Matrix4().makeBasis(w, normal, l);
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

export function PanelArray({
  items,
  panelWidthM,
  panelLengthM,
  mounting,
  baseY = 0,
  postsAtPanelEnds = false,
}: {
  items: PanelItem[];
  panelWidthM: number;
  panelLengthM: number;
  mounting: Mounting;
  /** Height the posts/legs stand on (ground, roof deck or pontoon top). */
  baseY?: number;
  /** E-W pairs: each module gets its own pair of legs at both ends instead of
   * posts at every second seam along a long row. */
  postsAtPanelEnds?: boolean;
}) {
  const W = panelWidthM;
  const L = panelLengthM;

  const cellTexture = useMemo(() => makeCellTexture(W, L), [W, L]);
  useEffect(() => () => cellTexture.dispose(), [cellTexture]);

  const glassGeometry = useMemo(
    () => new THREE.PlaneGeometry(W - FRAME_INSET * 2, L - FRAME_INSET * 2).rotateX(-Math.PI / 2),
    [W, L]
  );
  useEffect(() => () => glassGeometry.dispose(), [glassGeometry]);

  const parts = useMemo(() => {
    const panel: THREE.Matrix4[] = [];
    const glass: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    const rafters: THREE.Matrix4[] = [];
    const posts: THREE.Matrix4[] = [];
    const ballast: THREE.Matrix4[] = [];

    const railZ = [-0.28 * L, 0.28 * L];
    const hasPosts = mounting !== "flush";
    const legZ = mounting === "tracker" ? [0] : [-0.32 * L, 0.32 * L];
    const footY = mounting === "ballast" ? baseY + 0.14 : baseY;

    let idxInRow = 0;
    items.forEach((it, i) => {
      if (i > 0 && items[i - 1].rowKey !== it.rowKey) idxInRow = 0;
      const isLastInRow = i === items.length - 1 || items[i + 1].rowKey !== it.rowKey;

      const m = composeMatrix(it.position, it.quaternion);
      panel.push(m);
      glass.push(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, FRAME_T / 2 + 0.001, 0)));
      for (const z of railZ) {
        rails.push(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -FRAME_T / 2 - RAIL_T / 2, z)));
      }

      if (hasPosts) {
        const seamXs: number[] = [];
        if (postsAtPanelEnds) seamXs.push(-0.38 * W, 0.38 * W);
        else {
          if (idxInRow % 2 === 0) seamXs.push(-W / 2);
          if (isLastInRow) seamXs.push(W / 2);
        }
        for (const sx of seamXs) {
          // Rafter under the rails, spanning the module's length.
          rafters.push(
            m.clone().multiply(
              composeMatrix([sx, -FRAME_T / 2 - RAIL_T - 0.025, 0], null, [1, 1, mounting === "tracker" ? 0.35 : 0.78])
            )
          );
          for (const lz of legZ) {
            const top = new THREE.Vector3(sx, -FRAME_T / 2 - RAIL_T - 0.05, lz).applyMatrix4(m);
            const h = top.y - footY;
            if (h < 0.03) continue;
            posts.push(composeMatrix([top.x, footY + h / 2, top.z], null, [1, h, 1]));
            if (mounting === "ballast") ballast.push(composeMatrix([top.x, baseY + 0.07, top.z], null));
          }
        }
      }
      idxInRow++;
    });
    return { panel, glass, rails, rafters, posts, ballast };
  }, [items, W, L, mounting, baseY, postsAtPanelEnds]);

  return (
    <group>
      {/* Aluminium frame + white backsheet body */}
      <Instanced matrices={parts.panel}>
        <boxGeometry args={[W, FRAME_T, L]} />
        <meshStandardMaterial color="#b8bdc4" metalness={0.8} roughness={0.32} />
      </Instanced>
      {/* Glass + cells */}
      <Instanced matrices={parts.glass} castShadow={false}>
        <primitive object={glassGeometry} attach="geometry" />
        <meshPhysicalMaterial
          map={cellTexture}
          roughness={0.18}
          metalness={0.15}
          clearcoat={1}
          clearcoatRoughness={0.06}
          envMapIntensity={1.1}
        />
      </Instanced>
      <Instanced matrices={parts.rails}>
        <boxGeometry args={[W + 0.022, RAIL_T, 0.04]} />
        <meshStandardMaterial color="#9ea5ad" metalness={0.75} roughness={0.4} />
      </Instanced>
      <Instanced matrices={parts.rafters}>
        <boxGeometry args={[0.05, 0.05, L]} />
        <meshStandardMaterial color="#8f969e" metalness={0.7} roughness={0.45} />
      </Instanced>
      <Instanced matrices={parts.posts}>
        <boxGeometry args={[POST_W, 1, POST_W]} />
        <meshStandardMaterial color="#9aa0a6" metalness={0.65} roughness={0.5} />
      </Instanced>
      <Instanced matrices={parts.ballast}>
        <boxGeometry args={[0.38, 0.14, 0.38]} />
        <meshStandardMaterial color="#9c9a94" roughness={0.95} />
      </Instanced>
    </group>
  );
}
