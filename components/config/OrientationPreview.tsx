"use client";

import { OrientationScene } from "@/components/threed";
import { ThreeErrorBoundary } from "@/components/threed/ThreeErrorBoundary";
import { compassFull } from "./Compass";

/** Small live 3D view of one panel, in step with the orientation controls. */
export function OrientationPreview({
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
  const caption =
    tracking === 0
      ? `Tilt ${tilt}° · faces ${compassFull(azimuth)}`
      : tracking === 1
        ? "Turns around its axis through the day"
        : "Follows the sun in both directions";
  return (
    <div className="flex h-full min-h-64 flex-col border border-paper-200 bg-paper-50">
      <div className="relative min-h-56 flex-1">
        <div className="absolute inset-0">
          <ThreeErrorBoundary>
            <OrientationScene tilt={tilt} azimuth={azimuth} tracking={tracking} latDeg={latDeg} />
          </ThreeErrorBoundary>
        </div>
      </div>
      <p className="border-t border-paper-200 bg-card px-3 py-2 text-xs text-ink-600">
        <strong className="font-medium text-ink-900">{caption}</strong> · drag to look around
      </p>
    </div>
  );
}
