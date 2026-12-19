/** Colours of the Atlas charts on the night-900 surface. */

type Rgb = [number, number, number];

/** Output: night → ember → sun. Lightness rises steadily. */
const GLOW: Rgb[] = [[15, 28, 47], [74, 38, 30], [143, 66, 18], [206, 112, 20], [245, 168, 58], [255, 216, 138], [255, 246, 222]];
/** Change: blue for less, neutral for none, amber for more. */
const CHANGE: Rgb[] = [[122, 190, 245], [59, 135, 208], [33, 74, 118], [30, 42, 60], [120, 72, 24], [217, 138, 31], [255, 205, 120]];

function ramp(stops: Rgb[], t: number): Rgb {
  const at = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(at));
  const k = at - i;
  return stops[i].map((c, j) => Math.round(c + (stops[i + 1][j] - c) * k)) as Rgb;
}

/** t from 0 to 1. */
export const glow = (t: number) => ramp(GLOW, t);
/** t from −1 to 1. */
export const change = (t: number) => ramp(CHANGE, (t + 1) / 2);
export const css = (c: Rgb) => `rgb(${c.join(",")})`;

const gradient = (stops: Rgb[]) => `linear-gradient(to right, ${stops.map(css).join(", ")})`;
export const GLOW_GRADIENT = gradient(GLOW);
export const CHANGE_GRADIENT = gradient(CHANGE);

/** Series colours, checked with the dataviz validator on night-900. */
export const SERIES = { high: "#d98a1f", average: "#d9577a", low: "#3b87d0", chosen: "#e9eff8" };
/** Arrangements. Fixed is the reference, so it stays neutral; the other three
 * are told apart by colour and by name. */
export const ARRANGEMENT_COLOR = { fixed: "#b3c1d4", ew: "#d9577a", single: "#d98a1f", dual: "#3b87d0" };
export const TYPE_COLOR = { farm: "#d98a1f", floating: "#3b87d0", rooftop: "#d9577a" };
/** Cost groups, in stacking order. Neighbours pass the validator. */
export const COST_COLOR = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b"];
export const INK = { text: "#b3c1d4", muted: "#8c9eb7", grid: "#1d3150", axis: "#2f4868", surface: "#0b1626" };
