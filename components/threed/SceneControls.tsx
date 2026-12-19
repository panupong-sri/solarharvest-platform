"use client";

import { useEffect, type ComponentProps } from "react";
import { OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

const TOUCHES = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };

/** Orbit controls that don't trap a finger scrolling the page. Give the Canvas
 * the class `scene-touch`: one finger turns the view sideways or scrolls the
 * page up and down, and two fingers turn it any way. */
export function SceneControls(props: ComponentProps<typeof OrbitControls>) {
  const canvas = useThree((s) => s.gl.domElement);

  useEffect(() => {
    const keep = (e: TouchEvent) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    };
    canvas.addEventListener("touchstart", keep, { passive: false });
    canvas.addEventListener("touchmove", keep, { passive: false });
    return () => {
      canvas.removeEventListener("touchstart", keep);
      canvas.removeEventListener("touchmove", keep);
    };
  }, [canvas]);

  return <OrbitControls touches={TOUCHES} {...props} />;
}
