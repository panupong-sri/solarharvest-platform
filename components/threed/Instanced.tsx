"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import * as THREE from "three";

/** Thin InstancedMesh wrapper driven by a precomputed matrix list (and
 * optional per-instance colors). Matrices are written through the mesh ref
 * in a layout effect rather than by mutating memoised three.js objects during
 * render (React Compiler's `react-hooks/immutability` lint rejects that). */
export function Instanced({
  matrices,
  colors,
  children,
  castShadow = true,
  receiveShadow = true,
}: {
  matrices: THREE.Matrix4[];
  colors?: THREE.Color[];
  children: ReactNode;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) {
      colors.forEach((c, i) => mesh.setColorAt(i, c));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [matrices, colors]);

  if (matrices.length === 0) return null;
  return (
    <instancedMesh
      // A new instance count needs a new InstancedMesh (buffers are fixed-size).
      key={matrices.length}
      ref={ref}
      args={[undefined, undefined, matrices.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      {children}
    </instancedMesh>
  );
}

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

export function composeMatrix(
  position: [number, number, number] | THREE.Vector3,
  quaternion: THREE.Quaternion | null,
  scale: [number, number, number] = [1, 1, 1]
): THREE.Matrix4 {
  if (Array.isArray(position)) _p.set(position[0], position[1], position[2]);
  else _p.copy(position);
  _q.copy(quaternion ?? new THREE.Quaternion());
  _s.set(scale[0], scale[1], scale[2]);
  return new THREE.Matrix4().compose(_p, _q, _s);
}
