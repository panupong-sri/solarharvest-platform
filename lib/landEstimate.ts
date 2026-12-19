/** Land needed for a given capacity: the reverse of the polygon site plan. */
import { MODULE_GAP_M, tableGeometry } from "./sitePlan";
import type { LayoutConfigState, Orientation } from "./store";

export type LandEstimate = {
  modules: number;
  areaM2: number;
  /** Side of the square site the estimate assumes. */
  sideM: number;
  wpPerM2: number;
};

/** Assumes a square site with the edge setback on all four sides. */
export function estimateLand(
  kwp: number,
  layout: Omit<LayoutConfigState, "points">,
  orientation: Orientation,
): LandEstimate | null {
  const orient: Orientation = orientation.rooftop ? { ...orientation, tracking: 0 } : orientation;
  const table = tableGeometry(layout, orient);
  const util = Math.min(100, layout.utilizationPct || 0) / 100;
  if (!table || !(kwp > 0) || !(layout.modWp > 0) || !(util > 0)) return null;
  // Module power is rounded to 0.1 W, so a simulated whole number of modules
  // can come out slightly above it. Do not add a module for that.
  const exact = (kwp * 1000) / layout.modWp;
  const whole = Math.round(exact);
  const modules = whole > 0 && Math.abs(exact - whole) <= exact * 5e-4 ? whole : Math.ceil(exact);
  const positions = Math.ceil(modules / table.modulesPerTable) / util;
  const rowAreaM2 = positions * (table.tableU + MODULE_GAP_M) * table.pitchM;
  const sideM = Math.sqrt(rowAreaM2) + 2 * Math.max(0, layout.setbackM || 0);
  const areaM2 = sideM * sideM;
  return { modules, areaM2, sideM, wpPerM2: (kwp * 1000) / areaM2 };
}

/** Layout values for a newly selected module. The CEC library gives only the
 * area, so length and width are scaled to match it at the current proportions. */
export function layoutPatchForModule(
  specs: { Pmax_W: number; area_m2?: number },
  layout: Pick<LayoutConfigState, "modLenM" | "modWidM">,
): Partial<LayoutConfigState> {
  const current = layout.modLenM * layout.modWidM;
  const area = specs.area_m2 ?? 0;
  if (!(area > 0) || !(current > 0)) return { modWp: specs.Pmax_W };
  const k = Math.sqrt(area / current);
  return {
    modWp: specs.Pmax_W,
    modLenM: Number((layout.modLenM * k).toFixed(3)),
    modWidM: Number((layout.modWidM * k).toFixed(3)),
  };
}
