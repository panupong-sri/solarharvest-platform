import type { SolarType } from "./engine";
import { costFactor, type Costs } from "./lcoe";

/** Map data written by backend/scripts/build_atlas.py. */
export type Cells = {
  /** Index of the cell's country or province. */
  owner: number[];
  row: number[];
  col: number[];
  /** 1 where PVGIS had no data and a neighbour's values are used. */
  borrowed: number[];
  yield: number[];
  /** kWh/kWp per month: 12 arrays, one value per cell. */
  months: number[][];
  tilt: number[];
  heat: number[];
};
export type Grid = { built: string; source: string; west: number; south: number; step: number; cells: Cells };
export type World = Grid & { countries: { iso: string; name: string }[] };
export type Province = {
  name: string;
  thai: string;
  region: string;
  /** Map cells inside it. 0 for provinces smaller than a cell. */
  cells: number;
  yield: number;
  months: number[];
  tilt: number;
  heat: number;
};
export type Thailand = Grid & { provinces: Province[] };
export type Finance = { updated: string; extra: Record<string, number> };

export type Layer = "cf" | "lcoe" | "season" | "heat" | "tilt";

export const MONTH_DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Seasonality is capped here: it has no limit where the sun doesn't rise. */
export const SEASON_CAP = 20;

type LayerInfo = {
  name: string;
  /** What the map shows, in one sentence. */
  about: string;
  format: (v: number) => string;
  better: "high" | "low" | null;
  /** Fixed world colour range, so colours keep their meaning. */
  range: [number, number];
  log?: boolean;
};

export const LAYERS: Record<Layer, LayerInfo> = {
  cf: {
    name: "Capacity factor",
    about: "Share of its full power a panel averages over the year, day and night.",
    format: (v) => `${v.toFixed(1)}%`,
    better: "high",
    range: [8, 25],
  },
  lcoe: {
    name: "LCOE",
    about: "Lifetime cost of each kWh: building, running and financing, divided by output.",
    format: (v) => `${v.toFixed(v < 10 ? 2 : 1)}¢/kWh`,
    better: "low",
    range: [2, 8],
    log: true,
  },
  season: {
    name: "Seasonality",
    about: "Output of the best month divided by the worst. 1× means the same all year.",
    format: (v) => (v >= SEASON_CAP ? `over ${SEASON_CAP}×` : `${v.toFixed(1)}×`),
    better: "low",
    range: [1, 10],
    log: true,
  },
  heat: {
    name: "Heat loss",
    about: "Yearly output lost because hot panels, and dim light, work less well. Below zero, cold panels gain more than that.",
    format: (v) => `${v < -0.05 ? "−" : ""}${Math.abs(v).toFixed(1)}%`,
    better: "low",
    range: [-6, 14],
  },
  tilt: {
    name: "Best tilt",
    about: "Fixed angle, facing the equator, that makes the most energy in a year.",
    format: (v) => `${v.toFixed(0)}°`,
    better: null,
    range: [0, 60],
  },
};

/** Output against a solar farm: average of the 19 Sun lab places at 5 °C of
 * cooling over water. Checked in maps.test.ts. */
export const TYPE_YIELD: Record<SolarType, number> = { farm: 1, floating: 1.021, rooftop: 0.954 };

/** Heat loss comes from PVGIS for an open rack and has no floating or rooftop version. */
export const heatNote = (type: SolarType) => (type === "farm" ? "" : " Calculated for an open solar farm. Floating runs cooler and rooftop hotter.");

/** Best month ÷ worst month, by average day, so month length plays no part. */
export function seasonality(months: number[]): number {
  const daily = months.map((kwh, m) => kwh / MONTH_DAYS[m]);
  const low = Math.min(...daily);
  return low > 0 ? Math.min(SEASON_CAP, Math.max(...daily) / low) : SEASON_CAP;
}

export const capacityFactor = (kwhPerKwp: number) => (kwhPerKwp / 8760) * 100;
export const latitude = (grid: Grid, cell: number) => grid.south + (grid.cells.row[cell] + 0.5) * grid.step;
export const longitude = (grid: Grid, cell: number) => grid.west + (grid.cells.col[cell] + 0.5) * grid.step;

/** Relative land area of each cell: rows shrink towards the poles. */
export const areas = (grid: Grid) => grid.cells.row.map((_, i) => Math.cos((latitude(grid, i) * Math.PI) / 180));

/** costFactor for each owner. NaN where financing has no data. */
export function ownerFactors(costs: Costs, extras: (number | undefined)[] | null, owners: number): number[] {
  if (!extras) return Array<number>(owners).fill(costFactor(costs));
  return extras.map((e) => (e === undefined ? NaN : costFactor(costs, e)));
}

/** One layer's value for every cell. */
export function layerValues(grid: Grid, layer: Layer, type: SolarType, factors: number[]): Float32Array {
  const { cells } = grid;
  const scale = TYPE_YIELD[type];
  return Float32Array.from(cells.yield, (y, i) => {
    switch (layer) {
      case "cf":
        return capacityFactor(y * scale);
      case "lcoe":
        return factors[cells.owner[i]] / (y * scale);
      case "season":
        return seasonality(cells.months.map((m) => m[i]));
      case "heat":
        return cells.heat[i];
      case "tilt":
        return cells.tilt[i];
    }
  });
}

/** Place of a value in the colour range: 0 to 1 from `range[0]` to `range[1]`. */
export function position(layer: Layer, v: number, [lo, hi]: [number, number]): number {
  const t = LAYERS[layer].log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo);
  return Math.min(1, Math.max(0, t));
}

export function valueAt(layer: Layer, t: number, [lo, hi]: [number, number]): number {
  return LAYERS[layer].log ? lo * Math.pow(hi / lo, t) : lo + (hi - lo) * t;
}

/** Brightness 0 to 1. The bright end is always the better one for solar, and
 * the darkest land still stands out from the sea. */
export function brightness(layer: Layer, t: number): number {
  return 0.1 + 0.88 * (LAYERS[layer].better === "low" ? 1 - t : t);
}

/** Share of land area in each of `bins` equal steps of the colour range. */
export function histogram(values: ArrayLike<number>, weights: number[], layer: Layer, range: [number, number], bins: number): number[] {
  const out = Array<number>(bins).fill(0);
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) continue;
    out[Math.min(bins - 1, Math.floor(position(layer, values[i], range) * bins))] += weights[i];
    total += weights[i];
  }
  return total ? out.map((v) => v / total) : out;
}

/** Mean of a layer in each grid row, NaN for rows without land. */
export function rowMeans(grid: Grid, values: ArrayLike<number>): number[] {
  const sum: number[] = [];
  const count: number[] = [];
  grid.cells.row.forEach((r, i) => {
    if (!Number.isFinite(values[i])) return;
    sum[r] = (sum[r] ?? 0) + values[i];
    count[r] = (count[r] ?? 0) + 1;
  });
  return Array.from({ length: Math.max(...grid.cells.row) + 1 }, (_, r) => (count[r] ? sum[r] / count[r] : NaN));
}

/** Average daily output per kWp for each month, then each grid row. */
export function rowMonths(grid: Grid): number[][] {
  return grid.cells.months.map((month, m) => rowMeans(grid, month.map((kwh) => kwh / MONTH_DAYS[m])));
}

export type Country = {
  index: number;
  iso: string;
  name: string;
  cells: number;
  area: number;
  yield: number;
  heat: number;
  season: number;
  tilt: number;
  /** Points added to the discount rate, if known. */
  extra: number | undefined;
};

/** Area-weighted average of each country. */
export function countryMeans(world: World, finance: Finance): Country[] {
  const { cells, countries } = world;
  const weights = areas(world);
  const sums = countries.map(() => ({ n: 0, area: 0, yield: 0, heat: 0, tilt: 0, months: Array<number>(12).fill(0) }));
  cells.owner.forEach((o, i) => {
    const s = sums[o];
    const w = weights[i];
    s.n++;
    s.area += w;
    s.yield += cells.yield[i] * w;
    s.heat += cells.heat[i] * w;
    s.tilt += cells.tilt[i] * w;
    cells.months.forEach((m, k) => (s.months[k] += m[i] * w));
  });
  return countries.map(({ iso, name }, index) => {
    const s = sums[index];
    return {
      index,
      iso,
      name,
      cells: s.n,
      area: s.area,
      yield: s.yield / s.area,
      heat: s.heat / s.area,
      tilt: s.tilt / s.area,
      season: seasonality(s.months.map((v) => v / s.area)),
      extra: finance.extra[iso],
    };
  });
}

/** Distance between two places, km. */
export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
