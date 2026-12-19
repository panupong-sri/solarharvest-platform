/**
 * Row-to-row self-shading: how much annual energy a row pitch costs, and which
 * pitch to choose. Direct light only, with long rows on level ground.
 *
 * Geometry is solved in the cross-section perpendicular to the rows. `tanPhi`
 * is the tangent of the sun's zenith angle projected into that section,
 * positive toward the side the panels face. The shadow of one row clears the
 * next when pitch >= W (cosβ + sinβ tanPhi), W being the module depth along
 * the slope and β the tilt.
 *
 * `backend/app/services/row_shading.py` applies the same model to hourly
 * weather for the yield. Keep the two in step.
 */
import { clearSkyIrradiance } from "./clearSky";
import type { LayoutOrientation } from "./roofLayout";
import { tableGeometry, type LayoutGeometryInputs } from "./sitePlan";
import type { Orientation } from "./store";
import { computeSunPosition } from "./sunPosition";

const D2R = Math.PI / 180;

/** Below this projected sun angle spacing grows without limit, so the
 * shade-free rule stops here. */
export const MIN_DESIGN_SUN_DEG = 5;
const MAX_DESIGN_TAN = 1 / Math.tan(MIN_DESIGN_SUN_DEG * D2R);

export const DESIGN_HOURS = { start: 9, end: 15 } as const;
export const MIN_SHADE_LIMIT_PCT = 0.1;

export type PitchGoal = "limit" | "window" | "energy";

export type RowSection = {
  /** Module depth along the slope, metres. */
  widthM: number;
  tiltDeg: number;
  /** Compass direction the rows face. */
  facingDeg: number;
  /** Single-axis tracker with backtracking. */
  tracker: boolean;
  /** Bypass-diode sections a shadow crosses as it climbs the module. */
  blocks: number;
};

export type RowLayout = RowSection & {
  /** Pitch actually used by the layout. */
  pitchM: number;
  /** Tightest pitch at which rows do not overlap. */
  minPitchM: number;
  /** Plan-view depth of one row. */
  depthM: number;
};

/** Half-cut modules have two independent halves; in landscape a rising shadow
 * crosses the three diode strings one after another. */
export function shadeBlocks(orientation: LayoutOrientation): number {
  return orientation === "portrait" ? 2 : 3;
}

/** Row cross-section of a layout, or null where this model does not apply:
 * flush pitched roofs, E-W pairs and dual-axis trackers. */
export function rowLayout(inputs: LayoutGeometryInputs, orientation: Orientation): RowLayout | null {
  const orient: Orientation = orientation.rooftop ? { ...orientation, tracking: 0 } : orientation;
  const table = tableGeometry(inputs, orient);
  const tightest = tableGeometry({ ...inputs, pitchM: 0 }, orient);
  if (!table || !tightest || table.flush || table.mode === "ew" || orient.tracking === 2) return null;
  return {
    widthM: inputs.orientation === "portrait" ? inputs.modLenM : inputs.modWidM,
    tiltDeg: Math.min(90, Math.max(0, orient.tilt || 0)),
    facingDeg: table.facingDeg,
    tracker: orient.tracking === 1,
    blocks: shadeBlocks(inputs.orientation),
    pitchM: table.pitchM,
    minPitchM: tightest.pitchM,
    depthM: table.tableV,
  };
}

/** Pitch that exactly clears the shadow, as a multiple of the module depth.
 * Zero or less means the sun is behind the panel. */
function clearanceRatio(row: RowSection, tanPhi: number): number {
  // A tracker points at the sun within this section: β = φ.
  if (row.tracker) return Math.hypot(1, tanPhi);
  const b = row.tiltDeg * D2R;
  return Math.cos(b) + Math.sin(b) * tanPhi;
}

function tanProjectedZenith(altDeg: number, azDeg: number, facingDeg: number): number {
  return Math.cos((azDeg - facingDeg) * D2R) / Math.tan(altDeg * D2R);
}

/** Share of the module depth in the shadow of the row in front, 0–1. */
export function shadedFraction(row: RowSection, pitchM: number, altDeg: number, azDeg: number): number {
  if (altDeg <= 0) return 0;
  const ratio = clearanceRatio(row, tanProjectedZenith(altDeg, azDeg, row.facingDeg));
  return ratio > 0 ? Math.max(0, 1 - pitchM / (row.widthM * ratio)) : 0;
}

/** Share of direct-light power that survives a shaded fraction. Fixed rows
 * lose whole diode sections (Martinez et al. 2010). Backtracking trackers turn
 * away to avoid shade, which costs only the light they give up. */
export function beamFactor(row: RowSection, shaded: number): number {
  if (shaded <= 0) return 1;
  if (row.tracker) return 1 - shaded;
  return (1 - shaded) * (1 - Math.ceil(shaded * row.blocks - 1e-9) / (row.blocks + 1));
}

type SunSample = { ratio: number; beam: number };
export type ShadeYear = { samples: SunSample[]; total: number };

/** Clear-sky year for a row section: the 21st of each month, every 15 minutes. */
export function shadeYear(row: RowSection, latDeg: number): ShadeYear {
  const samples: SunSample[] = [];
  let total = 0;
  const b = row.tiltDeg * D2R;
  for (let month = 0; month < 12; month++) {
    const date = new Date(Date.UTC(2026, month, 21));
    for (let h = 0.125; h < 24; h += 0.25) {
      const sun = computeSunPosition(latDeg, h, date);
      if (sun.altitudeDeg <= 0) continue;
      const { dni, dhi } = clearSkyIrradiance(sun.altitudeDeg);
      const tanPhi = tanProjectedZenith(sun.altitudeDeg, sun.azimuthCompassDeg, row.facingDeg);
      const ratio = clearanceRatio(row, tanPhi);
      const beam = ratio > 0 ? dni * Math.sin(sun.altitudeDeg * D2R) * ratio : 0;
      const cosTilt = row.tracker ? 1 / Math.hypot(1, tanPhi) : Math.cos(b);
      total += beam + (dhi * (1 + cosTilt)) / 2;
      if (beam > 0) samples.push({ ratio, beam });
    }
  }
  return { samples, total };
}

/** Annual energy lost to row shading at a pitch, percent. */
export function shadingLossPct(row: RowSection, year: ShadeYear, pitchM: number): number {
  if (year.total <= 0) return 0;
  let lost = 0;
  for (const { ratio, beam } of year.samples) {
    const shaded = 1 - pitchM / (row.widthM * ratio);
    if (shaded > 0) lost += beam * (1 - beamFactor(row, shaded));
  }
  return (100 * lost) / year.total;
}

const DESIGN_DATES = [2, 5, 8, 11].map((month) => new Date(Date.UTC(2026, month, 21)));

export type ShadeFreePitch = {
  pitchM: number;
  /** Lowest sun angle in the row cross-section that the pitch is built for. */
  sunDeg: number;
  /** The sun gets lower than the 5° design floor, so some shading remains. */
  floored: boolean;
};

/** Tightest pitch with no shading from 9:00 to 15:00 solar time all year. */
export function shadeFreePitch(row: RowSection, latDeg: number): ShadeFreePitch {
  let worst = -Infinity;
  let floored = false;
  for (const date of DESIGN_DATES) {
    for (let h = DESIGN_HOURS.start; h <= DESIGN_HOURS.end; h += 0.25) {
      const sun = computeSunPosition(latDeg, h, date);
      if (sun.altitudeDeg <= 0) {
        floored = true;
        continue;
      }
      const t = tanProjectedZenith(sun.altitudeDeg, sun.azimuthCompassDeg, row.facingDeg);
      worst = Math.max(worst, row.tracker ? Math.abs(t) : t);
    }
  }
  if (worst > MAX_DESIGN_TAN) floored = true;
  const tan = Math.min(MAX_DESIGN_TAN, worst);
  return {
    pitchM: row.widthM * Math.max(0, clearanceRatio(row, tan)),
    sunDeg: Math.atan2(1, tan) / D2R,
    floored,
  };
}

const ceilCm = (m: number) => Math.ceil(m * 100 - 1e-6) / 100;

export type PitchSuggestion = {
  pitchM: number;
  lossPct: number;
  /** The goal could not be met in full. */
  limited: boolean;
};

/** Best pitch for a goal, rounded up to a centimetre so it never misses it. */
export function optimizePitch(
  row: RowLayout,
  year: ShadeYear,
  latDeg: number,
  goal: PitchGoal,
  limitPct: number,
): PitchSuggestion {
  const min = ceilCm(row.minPitchM);
  const loss = (p: number) => shadingLossPct(row, year, p);
  const result = (pitchM: number, limited = false) => ({ pitchM, lossPct: loss(pitchM), limited });

  if (goal === "window") {
    const free = shadeFreePitch(row, latDeg);
    return result(Math.max(min, ceilCm(free.pitchM)), free.floored);
  }

  if (goal === "energy") {
    let best = min;
    let bestYield = -Infinity;
    for (let i = 0, p = min; p <= min + 3 * row.widthM; p = min + ++i / 100) {
      const perArea = (100 - loss(p)) / p;
      if (perArea > bestYield + 1e-9) {
        bestYield = perArea;
        best = p;
      }
    }
    return result(ceilCm(best));
  }

  const limit = Math.max(MIN_SHADE_LIMIT_PCT, limitPct || 0);
  // Loss only falls as the pitch grows, so search whole centimetres by halving.
  let lo = Math.round(min * 100);
  let hi = lo + Math.ceil(30 * row.widthM * 100);
  if (loss(hi / 100) > limit) return result(hi / 100, true);
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (loss(mid / 100) <= limit) hi = mid;
    else lo = mid + 1;
  }
  return result(lo / 100);
}

/** Row values the API needs to include shading in the yield. */
export type RowShadingParams = { row_pitch: number; row_width: number; row_blocks: number };

export function rowShadingParams(inputs: LayoutGeometryInputs, orient: Orientation): RowShadingParams | undefined {
  const row = rowLayout(inputs, orient);
  return row ? { row_pitch: row.pitchM, row_width: row.widthM, row_blocks: row.blocks } : undefined;
}
