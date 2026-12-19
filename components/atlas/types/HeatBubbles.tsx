"use client";

import { hoverEnd } from "@/lib/pointer";
import { css, glow, GLOW_GRADIENT, INK } from "@/lib/atlas/color";
import { heatInsight } from "@/lib/atlas/compareInsights";
import { useAtlasStore } from "@/lib/atlas/store";
import type { Compared } from "@/lib/atlas/useMaps";
import { linear, niceTicks } from "@/components/wiki/figures/kit";
import { Panel, ScaleKey, useWidth } from "../ui";

const M = { t: 24, r: 24, b: 42, l: 48 };
const RATIO = [0.74, 0.87] as const;

/** Sunlight against temperature: the sunniest place isn't always the best. */
export function HeatBubbles({ places }: { places: Compared[] }) {
  const [ref, width] = useWidth(900);
  const { place, hoverPlace, setPlace, setHoverPlace } = useAtlasStore();
  const dots = places.map(({ site, runs }) => {
    const { light, total } = runs.farm.fixed;
    return { id: site.id, name: site.name.split(",")[0], light, total, temp: site.temp, ratio: total / light };
  });
  const H = width > 560 ? 440 : 360;
  const [iw, ih] = [width - M.l - M.r, H - M.t - M.b];
  const x = linear(900, 2900, 0, iw);
  const y = linear(Math.min(...dots.map((d) => d.temp)) - 4, Math.max(...dots.map((d) => d.temp)) + 4, ih, 0);
  const size = width > 560 ? 30 : 18;
  const r = (total: number) => size * Math.sqrt(total / 2200);
  const order = [...dots].sort((a, b) => b.total - a.total);
  const active = dots.find((d) => d.id === hoverPlace);

  // Names go beside their bubble. One that would cover another
  // name or bubble is left out; hovering still shows it.
  const named: { id: string; name: string; x: number; y: number; end: boolean }[] = [];
  for (const d of [...dots].sort((a, b) => Number(b.id === place) - Number(a.id === place))) {
    const end = x(d.light) > iw - 130;
    const px = x(d.light) + (end ? -1 : 1) * (r(d.total) + 5);
    const span = (p: { x: number; end: boolean; name: string }) => (p.end ? [p.x - p.name.length * 7, p.x] : [p.x, p.x + p.name.length * 7]);
    const mine = span({ x: px, end, name: d.name });
    const clear = dots.every((o) => {
      if (o.id === d.id) return true;
      const [cx, cy, cr] = [x(o.light), y(o.temp), r(o.total)];
      return Math.abs(cy - y(d.temp)) > cr + 5 || cx + cr < mine[0] || cx - cr > mine[1];
    });
    if (!clear && d.id !== place) continue;
    if (named.every((n) => Math.abs(n.y - y(d.temp)) > 14 || span(n)[1] < mine[0] || span(n)[0] > mine[1])) named.push({ id: d.id, name: d.name, x: px, y: y(d.temp), end });
  }

  return (
    <Panel
      title="The heat paradox"
      hint="Sunlight reaching the panels against average air temperature. Bigger bubbles make more energy, and brighter ones waste less of their sunlight."
      insight={heatInsight(dots)}
    >
      <div ref={ref}>
        <svg width={width} height={H} className="block" {...hoverEnd(() => setHoverPlace(null))}>
          <g transform={`translate(${M.l},${M.t})`}>
            {niceTicks(y.domain[0], y.domain[1], 5).map((v) => (
              <g key={v}>
                <line x2={iw} y1={y(v)} y2={y(v)} stroke={INK.grid} />
                <text x={-8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.muted} className="font-mono">
                  {v < 0 ? `−${-v}` : v}°
                </text>
              </g>
            ))}
            {[1000, 1500, 2000, 2500].map((v) => (
              <text key={v} x={x(v)} y={ih + 18} textAnchor="middle" fontSize={11} fill={INK.muted} className="font-mono">
                {v.toLocaleString("en-US")}
              </text>
            ))}
            <text x={iw} y={ih + 36} textAnchor="end" fontSize={11} fill={INK.text}>
              kWh/m² on the panel a year →
            </text>
            <text x={-M.l + 4} y={-10} fontSize={11} fill={INK.text}>
              Average air temperature, °C
            </text>
            {order.map((d) => (
              <circle
                key={d.id}
                cx={x(d.light)}
                cy={y(d.temp)}
                r={r(d.total)}
                role="button"
                tabIndex={0}
                aria-label={`${d.name}: ${Math.round(d.light)} kWh/m², ${d.temp} °C, ${Math.round(d.total)} kWh/kWp, performance ratio ${(d.ratio * 100).toFixed(0)}%`}
                fill={css(glow(0.25 + 0.7 * ((d.ratio - RATIO[0]) / (RATIO[1] - RATIO[0]))))}
                fillOpacity={active && active.id !== d.id ? 0.25 : 0.85}
                stroke={d.id === hoverPlace || d.id === place ? "#fff" : INK.surface}
                strokeWidth={d.id === hoverPlace || d.id === place ? 2.5 : 1.5}
                className="cursor-pointer"
                onPointerEnter={() => setHoverPlace(d.id)}
                onClick={() => setPlace(d.id)}
                onKeyDown={(e) => e.key === "Enter" && setPlace(d.id)}
              />
            ))}
            {!active &&
              named.map((n) => (
                <text key={n.id} x={n.x} y={n.y} dy="0.32em" textAnchor={n.end ? "end" : "start"} fontSize={12} fill="#e9eff8" stroke={INK.surface} strokeWidth={3} paintOrder="stroke" className="pointer-events-none">
                  {n.name}
                </text>
              ))}
          </g>
        </svg>
      </div>
      <div className="mt-2 flex min-h-5 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <span className="flex items-center gap-3 text-xs text-haze-400">
          Performance ratio
          <ScaleKey gradient={GLOW_GRADIENT} from={`${RATIO[0] * 100}%`} to={`${RATIO[1] * 100}%`} />
        </span>
        <span className="font-mono text-xs text-haze-100">
          {active && `${active.name}: ${Math.round(active.total).toLocaleString("en-US")} kWh/kWp, ${active.temp} °C, performance ratio ${(active.ratio * 100).toFixed(0)}%`}
        </span>
      </div>
    </Panel>
  );
}
