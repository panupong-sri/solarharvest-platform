/** Paper → light solar → dark solar, across value's share of max. Shared by
 * the monthly heatmap and the year carpet so a colour means the same in both. */
const STOPS: [number, [number, number, number]][] = [
  [0, [244, 247, 251]], // paper-50
  [0.5, [246, 185, 77]], // solar-300
  [1, [150, 80, 10]], // solar-700
];

export function outputRgb(value: number, max: number): [number, number, number] {
  const t = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const i = t <= 0.5 ? 0 : 1;
  const [t0, from] = STOPS[i];
  const [t1, to] = STOPS[i + 1];
  const k = (t - t0) / (t1 - t0);
  return from.map((c, j) => Math.round(c + (to[j] - c) * k)) as [number, number, number];
}

export function outputColor(value: number, max: number): string {
  return `rgb(${outputRgb(value, max).join(",")})`;
}

export const OUTPUT_GRADIENT = `linear-gradient(to right, ${STOPS.map(([t, c]) => `rgb(${c.join(",")}) ${t * 100}%`).join(", ")})`;
