import { CAPEX_DEFS, capexCalc, capexPresetRates, type ScaleTier, type SystemType } from "../capex";
import { DAYS, dayCurve, MONTH_START } from "../hourlyYear";
import { TRACKER_GCR, type Arrangement, type SolarType } from "./engine";
import { costFactor, type Costs } from "./lcoe";

export const ARRANGEMENTS: Arrangement[] = ["fixed", "ew", "single", "dual"];
export const TYPES: SolarType[] = ["farm", "floating", "rooftop"];

type Run = { tilt: number; total: number; light: number };
/** One place in compare.json, written by backend/scripts/compare_atlas.mts. */
export type PlaceRuns = { id: string; farm: Record<Arrangement, Run>; floating: Run; rooftop: Run };

/** Country codes of the Sun lab places, for their financing cost. */
export const PLACE_ISO: Record<string, string> = {
  Thailand: "THA",
  Singapore: "SGP",
  UAE: "ARE",
  Chile: "CHL",
  USA: "USA",
  Australia: "AUS",
  "South Africa": "ZAF",
  Kenya: "KEN",
  China: "CHN",
  India: "IND",
  Japan: "JPN",
  Mongolia: "MNG",
  Germany: "DEU",
  Iceland: "ISL",
};

const D2R = Math.PI / 180;
/** Widest and tightest fixed rows: always room to drive between them, and a
 * floor for the far north, where designers accept winter shade to save land. */
export const COVER_LIMITS = [0.3, 0.6] as const;
/** Panel power per area, W/m²: 22% efficient modules. */
export const PANEL_DENSITY = 220;

/** Share of the ground covered by tilted rows that don't shade each other for
 * two hours either side of noon on the shortest day. */
export function fixedCover(lat: number, tilt: number): number {
  const l = Math.abs(lat) * D2R;
  const dec = -23.44 * D2R;
  const h = 30 * D2R;
  const up = Math.sin(l) * Math.sin(dec) + Math.cos(l) * Math.cos(dec) * Math.cos(h);
  // Sunlight towards the equator, which casts the shadow from row to row.
  const across = Math.sin(l) * Math.cos(dec) * Math.cos(h) - Math.cos(l) * Math.sin(dec);
  if (up <= 0) return COVER_LIMITS[0];
  const cover = 1 / (Math.cos(tilt * D2R) + (Math.sin(tilt * D2R) * across) / up);
  return Math.min(COVER_LIMITS[1], Math.max(COVER_LIMITS[0], cover));
}

/** Ground covered by the other layouts. Our estimates. */
export const COVER = { ew: 0.85, single: TRACKER_GCR, dual: 0.15 };

/** Build cost against fixed panels, %. Our starting guesses: the app's cost
 * model only covers fixed panels. */
export const EXTRA_COST = { fixed: 0, ew: -3, single: 12, dual: 50 };

/** MWh a year from one hectare. */
export const perHectare = (kwhPerKwp: number, cover: number) => (kwhPerKwp * cover * PANEL_DENSITY * 10) / 1000;
/** Hectares for one megawatt. */
export const hectaresPerMw = (cover: number) => 100 / (cover * PANEL_DENSITY);

/** Extra build cost, %, at which a layout making `ratio` times the energy
 * costs the same per kWh. Running costs are taken as equal. */
export function breakEven(costs: Costs, ratio: number, extraRate = 0): number {
  const all = costFactor(costs, extraRate);
  const running = costFactor({ ...costs, capex: 0 }, extraRate);
  return ((ratio * all - running) / (all - running) - 1) * 100;
}

/** Build cost of one option at which it matches another's LCOE, $/Wp. */
export function matchingCapex(target: number, total: number, costs: Costs, extraRate = 0): number {
  const running = costFactor({ ...costs, capex: 0 }, extraRate);
  const perDollar = costFactor({ ...costs, capex: 1 }, extraRate) - running;
  return Math.max(0, (target * total - running) / perDollar);
}

/** Average day of each month: 12 rows of 24 hours. */
export function monthCurves(hourly: ArrayLike<number>): number[][] {
  return MONTH_START.map((first, m) => {
    const end = MONTH_START[m + 1] ?? DAYS;
    return Array.from({ length: 24 }, (_, h) => {
      let sum = 0;
      for (let d = first; d < end; d++) sum += hourly[d * 24 + h];
      return sum / (end - first);
    });
  });
}

export function averageDay(hourly: number[]): number[] {
  const sum = Array<number>(24).fill(0);
  for (let d = 0; d < DAYS; d++) dayCurve(hourly, d).forEach((v, h) => (sum[h] += v));
  return sum.map((v) => v / DAYS);
}

/** Mean over a window centred on each day, running round the new year. */
export function smooth(days: number[], window: number): number[] {
  const half = Math.floor(window / 2);
  return days.map((_, d) => {
    let sum = 0;
    for (let k = -half; k <= half; k++) sum += days[(d + k + days.length) % days.length];
    return sum / (2 * half + 1);
  });
}

export const COST_GROUPS = ["Modules", "Structure", "Electrical and grid", "Land works and labour", "Contractor and reserve"] as const;
const GROUP_OF: Record<string, (typeof COST_GROUPS)[number]> = {
  modules: "Modules",
  racking: "Structure",
  pontoon: "Structure",
  anchor: "Structure",
  inverter: "Electrical and grid",
  bos: "Electrical and grid",
  mv: "Electrical and grid",
  grid: "Electrical and grid",
  cable: "Electrical and grid",
  shore: "Electrical and grid",
  civil: "Land works and labour",
  labour: "Land works and labour",
};

/** The app's build cost, $/Wp, in five groups shared by all types. */
export function costGroups(system: SystemType, scale: ScaleTier): number[] {
  const { lines, epcCost, contCost } = capexCalc(system, 1, capexPresetRates(system, scale));
  return COST_GROUPS.map((g) => {
    const own = lines.reduce((s, l) => (GROUP_OF[l.id] === g ? s + l.cost : s), 0);
    return (own + (g === "Contractor and reserve" ? epcCost + contCost : 0)) / 1000;
  });
}
export const grouped = (system: SystemType) => CAPEX_DEFS[system].rows.every((r) => GROUP_OF[r.id]);
