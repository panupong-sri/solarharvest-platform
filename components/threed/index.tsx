"use client";

import dynamic from "next/dynamic";

export type { SceneMount, SceneElectrical } from "./Scene";

const loading = () => (
  <div className="flex h-full w-full items-center justify-center bg-paper-50 font-mono text-xs text-muted-foreground uppercase">
    Loading 3D view…
  </div>
);

/** WebGL requires `window`, so the 3D canvases must never render during SSR. */
export const Scene = dynamic(() => import("./Scene").then((m) => m.Scene), { ssr: false, loading });
export const OrientationScene = dynamic(() => import("./OrientationScene").then((m) => m.OrientationScene), {
  ssr: false,
  loading,
});
