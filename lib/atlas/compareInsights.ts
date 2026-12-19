/** Sentences worked out from the comparison charts. */
import { dailyTotals, MONTHS } from "../hourlyYear";
import { COST_GROUPS } from "./compare";
import type { Arrangement } from "./engine";

export const NAMES: Record<Arrangement, string> = { fixed: "Fixed", ew: "East-West", single: "Single-axis", dual: "Dual-axis" };
export type PerArrangement = Partial<Record<Arrangement, number>>;

const percent = (v: number) => `${Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}%`;
/** Names inside a sentence. */
const inline = (a: Arrangement) => (a === "ew" ? NAMES.ew : NAMES[a].toLowerCase());
const than = (v: number) => (v >= 100 ? `${(1 + v / 100).toFixed(1)} times as much as` : Math.abs(v) < 0.5 ? "about the same as" : `${percent(v)} ${v > 0 ? "more than" : "less than"}`);
const versus = (a: number, b: number) => (a / b - 1) * 100;
const top = (v: PerArrangement) => (Object.entries(v) as [Arrangement, number][]).reduce((a, b) => (b[1] > a[1] ? b : a))[0];

/** curves: 24 hourly values for each arrangement. */
export function raceInsight(curves: Partial<Record<Arrangement, number[]>>): string {
  const sum = (v: number[]) => v.reduce((a, x) => a + x, 0);
  const totals = Object.fromEntries(Object.entries(curves).map(([k, v]) => [k, sum(v)])) as PerArrangement;
  const base = totals.fixed!;
  if (base < 0.05) return "There is almost no sun on this day, so every arrangement makes next to nothing.";
  const edges = (v: number[]) => sum(v.filter((_, h) => h < 9 || h >= 16));
  const best = top(totals);
  const first = best === "fixed" ? "Fixed panels make the most on this day" : `${NAMES[best]} makes the most here, ${than(versus(totals[best]!, base))} fixed panels`;
  const shape = curves.single ?? curves.ew!;
  const name = curves.single ? "Single-axis trackers" : "East-West panels";
  return `${first}. ${name} make ${percent((edges(shape) / sum(shape)) * 100)} of their energy before 09:00 or after 16:00, against ${percent((edges(curves.fixed!) / base) * 100)} for fixed.`;
}

export function landInsight(output: PerArrangement, land: PerArrangement): string {
  const [a, b] = [top(output), top(land)];
  const lead = versus(land[b]!, land.fixed!);
  if (a === b && a === "fixed") return "Fixed rows lead on both measures here. East-West panels only win per hectare when they are packed closely.";
  if (a === b) return `${NAMES[a]} leads on both measures here, with ${percent(lead)} more energy per hectare than fixed rows.`;
  return `The order changes with the question. ${NAMES[a]} makes the most per panel, but ${inline(b)} makes the most per hectare${b === "fixed" ? "" : `, ${than(lead)} fixed rows`}. If land is scarce, density beats the perfect angle.`;
}

/** Monthly curves of the chosen and the fixed arrangement. */
export function ridgeInsight(name: Arrangement, chosen: number[][], fixed: number[][]): string {
  const day = (v: number[][]) => v.map((m) => m.reduce((a, x) => a + x, 0));
  const [a, b] = [day(chosen), day(fixed)];
  const high = a.indexOf(Math.max(...a));
  const low = a.indexOf(Math.min(...a));
  const range = `${MONTHS[high]} has the fullest days at ${a[high].toFixed(1)} kWh and ${MONTHS[low]} the thinnest at ${a[low].toFixed(1)} kWh.`;
  if (name === "fixed") return `${range} Choose another arrangement to compare its shape with fixed panels.`;
  const gain = a.map((v, m) => (b[m] > 0.2 ? versus(v, b[m]) : NaN));
  const known = gain.filter(Number.isFinite);
  const [best, worst] = [gain.indexOf(Math.max(...known)), gain.indexOf(Math.min(...known))];
  const put = (m: number) => `${gain[m] < 0 ? "−" : "+"}${percent(gain[m])} in ${MONTHS[m]}`;
  return `${range} Against fixed panels, ${inline(name)} ranges from ${put(worst)} to ${put(best)}.`;
}

export function clockInsight(hourly: number[]): string {
  const days = dailyTotals(hourly);
  const mean = days.reduce((a, v) => a + v, 0) / days.length;
  // Longest run of days below average.
  let run = 0;
  let longest = 0;
  for (const d of [...days, ...days]) {
    run = d < mean ? run + 1 : 0;
    longest = Math.max(longest, Math.min(run, days.length));
  }
  const swing = days.reduce((a, v) => a + Math.abs(v - mean), 0) / days.length / mean;
  return `A round ring would mean the same output every day. Here the typical day is ${Math.round(swing * 100)}% away from the average, and the longest run of below-average days lasts ${longest} days.`;
}

/** gains: single-axis gain over fixed, %, by place name. */
export function gainInsight(gains: { name: string; gain: number }[]): string {
  const order = [...gains].sort((a, b) => b.gain - a.gain);
  const [first, last] = [order[0], order[order.length - 1]];
  const strong = order.filter((g) => g.gain >= 15).length;
  return `A single-axis tracker adds ${percent(first.gain)} in ${first.name} but only ${percent(last.gain)} in ${last.name}. It adds 15% or more in ${strong} of ${order.length} places. It suits clear skies and a high sun, because its panels lie flat at noon.`;
}

/** lcoe in cents, limits: break-even extra build cost, assumed: extra cost set on the sliders. */
export function worthInsight(lcoe: PerArrangement, limits: PerArrangement, assumed: PerArrangement): string {
  const order = (Object.entries(lcoe) as [Arrangement, number][]).sort((a, b) => a[1] - b[1]);
  const [best, next] = order;
  const gap = versus(next[1], best[1]);
  const first = gap < 0.5 ? `${NAMES[best[0]]} and ${inline(next[0])} cost about the same per kWh` : `${NAMES[best[0]]} is the cheapest at ${best[1].toFixed(2)}¢ per kWh`;
  const key: Arrangement = limits.single !== undefined ? "single" : "ew";
  const limit = limits[key]!;
  const change = limit < 0 ? `only if it costs at least ${percent(limit)} less` : `if it costs no more than ${percent(limit)} more`;
  const verdict = assumed[key]! <= limit ? "and the assumption is inside that limit" : "but the assumption is above that limit";
  return `${first}. ${NAMES[key]} pays off here ${change} to build than fixed, ${verdict}.`;
}

type TypeRow = { name: string; farm: number; floating: number; rooftop: number };
/** match: build cost at which floating equals the farm, as % above the farm's. */
export function typeInsight(rows: TypeRow[], match: number, premium: number): string {
  const won = rows.filter((r) => r.floating < r.farm).length;
  const extra = rows.reduce((s, r) => s + versus(r.floating, r.farm), 0) / rows.length;
  const roof = rows.reduce((s, r) => s + versus(r.rooftop, r.farm), 0) / rows.length;
  const lead = won === 0 ? `Floating costs more per kWh than a farm in all ${rows.length} places, by ${percent(extra)} on average` : `Floating beats a farm in ${won} of ${rows.length} places`;
  const limit = match < 0 ? `${percent(match)} less` : `${percent(match)} more`;
  return `${lead}. Cool water adds about 2% output, but upkeep costs more, so floating only matches a farm if it costs ${limit} to build, against ${percent(premium)} ${premium < 0 ? "less" : "more"} now. Rooftop comes out ${than(roof)} a farm.`;
}

/** hectares: land for a 10 MW farm at the chosen place. */
export function costInsight(ground: number[], fpv: number[], hectares: number, place: string): string {
  const sum = (v: number[]) => v.reduce((a, x) => a + x, 0);
  const gaps = fpv.map((v, i) => v - ground[i]);
  const most = gaps.indexOf(Math.max(...gaps));
  return `Floating costs ${percent(versus(sum(fpv), sum(ground)))} more than a farm, and ${percent((gaps[most] / sum(gaps)) * 100)} of the gap is ${COST_GROUPS[most].toLowerCase()}. What it saves is land: a 10 MW farm near ${place} takes about ${hectares.toFixed(0)} hectares for the rows alone.`;
}

export type Climate = { name: string; light: number; temp: number; total: number };
export function heatInsight(places: Climate[]): string {
  // The clearest case of less sunlight making more power.
  let best: [Climate, Climate] | null = null;
  let score = 0;
  for (const hot of places) {
    for (const cool of places) {
      if (cool.light >= hot.light || cool.total <= hot.total) continue;
      const s = Math.min(hot.light / cool.light, cool.total / hot.total);
      if (s > score) [score, best] = [s, [hot, cool]];
    }
  }
  const ratio = (p: Climate) => (p.total / p.light) * 100;
  const order = [...places].sort((a, b) => ratio(b) - ratio(a));
  const [first, last] = [order[0], order[order.length - 1]];
  const range = `Panels in ${first.name} turn ${ratio(first).toFixed(0)}% of their rated potential into power, against ${ratio(last).toFixed(0)}% in ${last.name}.`;
  if (!best) return range;
  const [hot, cool] = best;
  return `${hot.name} gets ${percent(versus(hot.light, cool.light))} more sunlight on its panels than ${cool.name}, yet makes ${percent(versus(hot.total, cool.total))} less power, because heat wears it down. ${range}`;
}
