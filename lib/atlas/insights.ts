/** Sentences worked out from what each Atlas chart is showing. */
import { dailyTotals, dayLabel, DAYS, MONTH_START, MONTHS } from "../hourlyYear";
import { MAP_TILTS, sunAngles, sunVector, type AngleMap, type Site } from "./engine";
import { LAYERS, SEASON_CAP, type Country, type Layer, type Province } from "./maps";

const pct = (share: number) => {
  const v = share * 100;
  return v > 0 && v < 1 ? "under 1%" : v > 99 && v < 100 ? "over 99%" : `${Math.round(v)}%`;
};
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const cents = (v: number) => `${v.toFixed(1)}¢`;

/** Countries big enough to average fairly on a 1° map. */
const LARGE = 5;
/** Round LCOE limit used in the text, cents per kWh. */
export const CHEAP = 4;

/** Share of weight whose value passes a test. */
function share(values: ArrayLike<number>, weights: number[], test: (v: number) => boolean): number {
  let hit = 0;
  let all = 0;
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) continue;
    all += weights[i];
    if (test(values[i])) hit += weights[i];
  }
  return all ? hit / all : 0;
}

function weightedMedian(values: ArrayLike<number>, weights: number[]): number {
  const order = Array.from(values, (v, i) => [v, weights[i]] as const)
    .filter(([v]) => Number.isFinite(v))
    .sort((a, b) => a[0] - b[0]);
  const half = order.reduce((s, [, w]) => s + w, 0) / 2;
  let run = 0;
  for (const [v, w] of order) if ((run += w) >= half) return v;
  return NaN;
}

const by = (list: Country[], key: (c: Country) => number) => [...list].sort((a, b) => key(b) - key(a));

export function worldInsight(input: {
  layer: Layer;
  values: ArrayLike<number>;
  /** LCOE of the same cells with the same financing everywhere. */
  plain: ArrayLike<number>;
  weights: number[];
  lats: number[];
  countries: Country[];
  financed: boolean;
}): string {
  const { layer, values, plain, weights, lats, financed } = input;
  const large = input.countries.filter((c) => c.cells >= LARGE);
  const { format } = LAYERS[layer];
  switch (layer) {
    case "cf": {
      const order = by(large, (c) => c.yield);
      const [top, bottom] = [order[0], order[order.length - 1]];
      return `Half of all land passes ${format(weightedMedian(values, weights))}. Among countries with at least ${LARGE} map cells, ${top.name} has the highest average and ${bottom.name} the lowest. The same panel makes ${(top.yield / bottom.yield).toFixed(1)} times as much in the first as in the second.`;
    }
    case "lcoe": {
      const cheap = share(values, weights, (v) => v < CHEAP);
      if (!financed) {
        return `${capital(pct(cheap))} of land could make power for under ${CHEAP}¢ per kWh. The median is ${cents(weightedMedian(values, weights))}. Build cost and financing are the same everywhere here, so this map mirrors the capacity factor map.`;
      }
      // Compare the same land, leaving out countries without a rate.
      const rated = Array.from(plain, (v, i) => (Number.isFinite(values[i]) ? v : NaN));
      const before = share(rated, weights, (v) => v < CHEAP);
      return `Country financing cuts the land under ${CHEAP}¢ per kWh from ${pct(before)} to ${pct(cheap)}, and lifts the median from ${cents(weightedMedian(rated, weights))} to ${cents(weightedMedian(values, weights))}. The sunlight hasn't changed, only the cost of borrowing.`;
    }
    case "season": {
      const steady = share(values, weights, (v) => v < 1.5);
      const steep = share(values, weights, (v) => v >= 3);
      return `On ${pct(steady)} of land the best month makes less than 1.5 times the worst, so output is steady all year. On ${pct(steep)} it makes 3 times or more, which means storage or other power in winter.`;
    }
    case "heat": {
      const order = by(large, (c) => c.heat);
      const [top, bottom] = [order[0], order[order.length - 1]];
      const least = bottom.heat < 0 ? `In ${bottom.name} the cold adds ${format(-bottom.heat)} instead` : `${bottom.name} loses the least, ${format(bottom.heat)}`;
      return `Among countries with at least ${LARGE} map cells, ${top.name} loses the most, ${format(top.heat)} on average. ${least}. The hottest places are often sunny, so heat takes back part of what the sunshine gives.`;
    }
    case "tilt": {
      // Slope of tilt against latitude through zero, where people mostly live.
      let top = 0;
      let bottom = 0;
      lats.forEach((lat, i) => {
        if (Math.abs(lat) > 55) return;
        top += weights[i] * values[i] * Math.abs(lat);
        bottom += weights[i] * lat * lat;
      });
      return `A quick rule from this map: best tilt is about ${(top / bottom).toFixed(2)} × latitude up to 55°. Cloudy places sit lower, because they catch light from the whole sky.`;
    }
  }
}

/** lcoe: cents per kWh by country index, NaN without a rate. */
export function countryInsight(countries: Country[], lcoe: number[], financed: boolean): string {
  if (!financed) {
    return "With the same cost everywhere, only sunlight matters, so every country sits on one curve. Switch to country financing to see them spread out.";
  }
  const known = countries.filter((c) => c.cells >= LARGE && Number.isFinite(lcoe[c.index]));
  const order = by(known, (c) => c.yield);
  const sunny = order.slice(0, Math.ceil(order.length / 4));
  const dear = sunny.reduce((a, b) => (lcoe[b.index] > lcoe[a.index] ? b : a));
  const cheap = known.reduce((a, b) => (lcoe[b.index] < lcoe[a.index] ? b : a));
  const beaten = known.filter((c) => c.yield < dear.yield && lcoe[c.index] < lcoe[dear.index]).length;
  return `Among countries with at least ${LARGE} map cells, ${dear.name} is in the top quarter for output, but costly financing lifts its power to ${cents(lcoe[dear.index])} per kWh. ${beaten} with lower output make it cheaper. ${cheap.name} is the cheapest at ${cents(lcoe[cheap.index])}.`;
}

/** rows: latitude of each grid row. months: rowMonths(). */
export function latitudeInsight(rows: number[], months: number[][]): string {
  const ratio = (lo: number, hi: number) => {
    const daily = months.map((m) => {
      const inside = m.filter((v, r) => rows[r] >= lo && rows[r] < hi && Number.isFinite(v));
      return inside.reduce((a, v) => a + v, 0) / inside.length;
    });
    return Math.max(...daily) / Math.min(...daily);
  };
  return `Near the equator (10°S to 10°N) the best month makes ${ratio(-10, 10).toFixed(1)} times the worst. Between 50°N and 60°N it makes ${ratio(50, 60).toFixed(1)} times. South of the equator the pattern flips by six months.`;
}

/** Provinces with fewer map cells are left out of the text: one cell that is
 * mostly sea can look sunnier than the land. */
const FEW = 3;

/** Says why the top or bottom of the list isn't the province in the text. */
function tooSmall(ends: Province[], show: (p: Province) => string): string {
  const cells = (p: Province) => (p.cells === 1 ? "one map cell" : `${p.cells} map cells`);
  if (!ends.length) return "";
  if (ends.length === 1) return ` ${ends[0].name} scores ${show(ends[0])}, but has only ${cells(ends[0])}, too few to compare fairly.`;
  return ` ${ends.map((p) => `${p.name} (${show(p)}, ${cells(p)})`).join(" and ")} are too small to compare fairly.`;
}

export function thailandInsight(provinces: Province[], layer: Layer, value: (p: Province) => number): string {
  const better = LAYERS[layer].better;
  const all = [...provinces].sort((a, b) => (better === "low" ? value(a) - value(b) : value(b) - value(a)));
  const order = all.filter((p) => p.cells >= FEW);
  const [first, last] = [order[0], order[order.length - 1]];
  const { format } = LAYERS[layer];
  const [a, b] = [value(first), value(last)];
  const ends = [all[0], all[all.length - 1]].filter((p) => p !== first && p !== last);
  const caution = tooSmall(ends, (p) => format(value(p)));
  if (layer === "tilt") {
    return `Best tilt runs from ${format(b)} in ${last.name} to ${format(a)} in ${first.name}. It rises towards the north, as the sun sits lower in the sky.${caution}`;
  }
  const gap = (Math.max(a, b) / Math.min(a, b) - 1) * 100;
  const size = layer === "heat" ? "" : `, a gap of ${gap.toFixed(0)}%`;
  return `${first.name} does best at ${format(a)} and ${last.name} worst at ${format(b)}${size}.${caution}`;
}

export function regionInsight(provinces: Province[], layer: Layer, value: (p: Province) => number): string {
  const low = LAYERS[layer].better === "low";
  const groups = new Map<string, number[]>();
  for (const p of provinces) if (p.cells >= FEW) groups.set(p.region, [...(groups.get(p.region) ?? []), value(p)]);
  const means = [...groups].map(([name, v]) => ({ name, mean: v.reduce((a, x) => a + x, 0) / v.length, spread: Math.max(...v) - Math.min(...v) }));
  means.sort((a, b) => (low ? a.mean - b.mean : b.mean - a.mean));
  const [first, last] = [means[0], means[means.length - 1]];
  const wide = means.reduce((a, b) => (b.spread > a.spread ? b : a));
  const { format } = LAYERS[layer];
  const site = layer === "tilt" ? "" : ` Provinces differ most within the ${wide.name} region, so the exact site matters more there.`;
  const lead = LAYERS[layer].better ? `The ${first.name} region leads` : `The ${first.name} region is highest`;
  return `${lead} with an average of ${format(first.mean)}, against ${format(last.mean)} in the ${last.name} region.${site}`;
}

// --- Sun lab ---------------------------------------------------------------

const span = (hours: number) => {
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};

export function domeInsight(site: Pick<Site, "lat" | "lon" | "tzHours" | "name">, day: number): string {
  const STEPS = 480;
  let up = 0;
  let top = -90;
  for (let i = 0; i < STEPS; i++) {
    const { altitude } = sunAngles(sunVector(site, day * 24 + (i * 24) / STEPS));
    // Sunrise and sunset: upper edge of the sun, bent by the air.
    if (altitude > -0.83) up++;
    top = Math.max(top, altitude);
  }
  const date = dayLabel(day);
  if (up === 0) return `The sun doesn't rise in ${site.name} on ${date}.`;
  const length = up === STEPS ? "the sun never sets" : `daylight lasts ${span((up * 24) / STEPS)}`;
  return `On ${date} ${length} and the sun climbs to ${Math.max(0, top).toFixed(0)}°. The higher it climbs, the flatter the panel should lie.`;
}

/** pair: East-West panels, which face two opposite ways at once. */
export function angleInsight(map: AngleMap, pair = false): string {
  const { best } = map;
  const limit = best.total * 0.99;
  const at = (tilt: number) => {
    const t = Math.min(MAP_TILTS.length - 1.001, tilt / 5);
    const a = best.azimuth / 15;
    const mix = (row: number[]) => row[Math.floor(a)] + ((row[Math.floor(a) + 1] ?? row[0]) - row[Math.floor(a)]) * (a % 1);
    const [r0, r1] = [mix(map.values[Math.floor(t)]), mix(map.values[Math.floor(t) + 1])];
    return r0 + (r1 - r0) * (t % 1);
  };
  let low = best.tilt;
  let high = best.tilt;
  while (low > 0 && at(low - 1) >= limit) low--;
  while (high < 90 && at(high + 1) >= limit) high++;
  const wall = Math.min(...map.values[MAP_TILTS.length - 1]);
  if (pair) {
    return `East-West pairs work best low: any tilt from ${low}° to ${high}° keeps 99% of the best output. Standing them upright keeps as little as ${pct(wall / best.total)}.`;
  }
  return `Small errors cost little: facing the best way, any tilt from ${low}° to ${high}° keeps 99% of the best output. The worst choice, upright and facing away from the sun, keeps ${pct(wall / best.total)}.`;
}

export function yearInsight(hourly: number[]): string {
  const days = dailyTotals(hourly);
  const total = days.reduce((a, v) => a + v, 0);
  const months = MONTHS.map((name, m) => {
    const inside = days.slice(MONTH_START[m], MONTH_START[m + 1] ?? DAYS);
    return { name, mean: inside.reduce((a, v) => a + v, 0) / inside.length };
  });
  const top = months.reduce((a, b) => (b.mean > a.mean ? b : a));
  const low = months.reduce((a, b) => (b.mean < a.mean ? b : a));
  const midday = hourly.reduce((a, v, i) => (i % 24 >= 10 && i % 24 < 14 ? a + v : a), 0);
  const times = low.mean > 0 ? Math.min(SEASON_CAP, top.mean / low.mean) : SEASON_CAP;
  const versus = times >= SEASON_CAP ? `over ${SEASON_CAP} times` : `${times.toFixed(1)} times`;
  return `${top.name} is the strongest month and makes ${versus} as much a day as ${low.name}, the weakest. The four hours from 10:00 to 14:00 bring ${pct(midday / total)} of the year's energy.`;
}

export function dayInsight(hourly: number[]): string {
  const days = dailyTotals(hourly);
  const high = Math.max(...days);
  const low = Math.min(...days);
  const mean = days.reduce((a, v) => a + v, 0) / days.length;
  const poor = days.filter((d) => d < mean / 2).length;
  const ratio = low > 0.005 * high ? `The best day makes as much as ${(high / low).toFixed(high / low < 10 ? 1 : 0)} of the worst` : "The worst day makes almost nothing";
  return `${ratio}. ${poor} ${poor === 1 ? "day falls" : "days fall"} below half the average, which is what a battery or backup has to cover.`;
}

export function skyInsight(site: Pick<Site, "up" | "east">, hourly: number[]): string {
  let total = 0;
  let high = 0;
  let morning = 0;
  hourly.forEach((v, i) => {
    total += v;
    if (site.up[i] > Math.SQRT1_2) high += v;
    if (site.east[i] > 0) morning += v;
  });
  const am = morning / total;
  const side = Math.abs(am - 0.5) < 0.02 ? "Morning and afternoon are evenly matched" : `${am > 0.5 ? "Mornings" : "Afternoons"} bring ${pct(Math.max(am, 1 - am))} of it`;
  return `${capital(pct(high / total))} of the energy comes with the sun more than 45° high. ${side}.`;
}

