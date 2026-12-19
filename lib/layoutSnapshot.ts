import { computeSitePlan } from "./sitePlan";
import type { LayoutConfigState, LayoutSnapshot, Orientation } from "./store";

export const NEEDS_POLYGON = "Add at least 3 points to the polygon, or switch to Single point.";

/** Freezes the layout inputs at calculation time, or null if nothing fits. */
export function makeLayoutSnapshot(
  config: LayoutConfigState,
  from: Orientation,
  latDeg: number,
): LayoutSnapshot | null {
  const orient: Orientation = {
    tilt: from.tilt,
    azimuth: from.azimuth,
    tracking: from.rooftop ? 0 : from.tracking,
    rooftop: from.rooftop,
    fpv: from.fpv,
  };
  const plan = computeSitePlan({ ...config, orient });
  if (!plan || plan.modules === 0) return null;
  const { points: _points, ...layout } = config;
  void _points;
  return { layout, orient, latDeg, modules: plan.modules };
}
