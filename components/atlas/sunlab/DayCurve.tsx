"use client";

import { useMemo } from "react";
import { INK, SERIES } from "@/lib/atlas/color";
import { useAtlasStore } from "@/lib/atlas/store";
import { dailyTotals, dayCurve, dayLabel } from "@/lib/hourlyYear";
import { dayInsight } from "@/lib/atlas/insights";
import { linear, niceTicks, path } from "@/components/wiki/figures/kit";
import { clock, Panel, TextButton, useWidth } from "../ui";

const M = { t: 14, r: 12, b: 26, l: 40 };

export function DayCurve({ hourly, minute, peak }: { hourly: number[]; minute: number; peak: number }) {
  const [ref, width] = useWidth();
  const { day, hour, setTime } = useAtlasStore();

  const { high, low, average, totals, mean } = useMemo(() => {
    const totals = dailyTotals(hourly);
    return {
      totals,
      high: totals.indexOf(Math.max(...totals)),
      low: totals.indexOf(Math.min(...totals)),
      mean: totals.reduce((a, v) => a + v, 0) / 365,
      average: Array.from({ length: 24 }, (_, h) => {
        let sum = 0;
        for (let d = 0; d < 365; d++) sum += hourly[d * 24 + h];
        return sum / 365;
      }),
    };
  }, [hourly]);

  const insight = useMemo(() => dayInsight(hourly), [hourly]);
  const chosen = dayCurve(hourly, day);
  const series = [
    { id: "high", name: "Highest day", date: dayLabel(high), kwh: totals[high], values: dayCurve(hourly, high), color: SERIES.high },
    { id: "average", name: "Average day", date: "all year", kwh: mean, values: average, color: SERIES.average },
    { id: "low", name: "Lowest day", date: dayLabel(low), kwh: totals[low], values: dayCurve(hourly, low), color: SERIES.low },
    { id: "chosen", name: "Chosen day", date: dayLabel(day), kwh: totals[day], values: chosen, color: SERIES.chosen },
  ];

  // Fills the panel beside the sky plot on wide screens.
  const H = width > 560 ? 390 : 250;
  const iw = width - M.l - M.r;
  const ih = H - M.t - M.b;
  const x = linear(0, 24, 0, iw);
  const top = Math.max(peak, ...series.flatMap((s) => s.values));
  const y = linear(0, top, ih, 0);
  const at = (values: number[]): [number, number][] => values.map((v, h) => [x(h + minute / 60), y(v)]);
  const slot = Math.min(23, Math.max(0, hour - minute / 60));
  const before = Math.floor(slot);
  const value = chosen[before] + ((chosen[before + 1] ?? 0) - chosen[before]) * (slot - before);

  const flip = x(hour) > iw - 120;

  function scrub(e: React.PointerEvent<SVGSVGElement>) {
    if (e.type === "pointermove" && e.buttons === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTime({ hour: Math.min(23.9, Math.max(0, x.invert(e.clientX - r.left - M.l))) });
  }

  return (
    <Panel
      title="A day of power"
      insight={insight}
      hint="Output per kWp at each hour. Drag across the chart to move the sun."
      actions={
        <div className="flex gap-2">
          <TextButton onClick={() => setTime({ day: high })}>Highest day</TextButton>
          <TextButton onClick={() => setTime({ day: low })}>Lowest day</TextButton>
        </div>
      }
    >
      <div ref={ref}>
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`Daily output. ${series.map((s) => `${s.name} ${s.kwh.toFixed(1)} kWh`).join(", ")}.`}
          className="block cursor-ew-resize touch-pan-y select-none"
          onPointerDown={scrub}
          onPointerMove={scrub}
        >
          <g transform={`translate(${M.l},${M.t})`}>
            {niceTicks(0, top, 4).map((v) => (
              <g key={v}>
                <line x2={iw} y1={y(v)} y2={y(v)} stroke={INK.grid} />
                <text x={-8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.muted} className="font-mono">
                  {v}
                </text>
              </g>
            ))}
            {[0, 4, 8, 12, 16, 20, 24].map((h) => (
              <text key={h} x={x(h)} y={ih + 18} textAnchor="middle" fontSize={11} fill={INK.muted} className="font-mono">
                {String(h).padStart(2, "0")}
              </text>
            ))}
            <path d={`${path(at(average))}L${x(23 + minute / 60)},${ih}L${x(minute / 60)},${ih}Z`} fill={SERIES.average} opacity={0.14} />
            {series.map((s) => (
              <path
                key={s.id}
                d={path(at(s.values))}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeDasharray={s.id === "chosen" ? "5 4" : undefined}
              />
            ))}
            <line x1={x(hour)} x2={x(hour)} y1={0} y2={ih} stroke="#ffd27a" strokeWidth={1} />
            <circle cx={x(hour)} cy={y(value)} r={5} fill="#ffd27a" stroke={INK.surface} strokeWidth={2} />
            <text
              x={x(hour) + (flip ? -8 : 8)}
              y={10}
              textAnchor={flip ? "end" : "start"}
              fontSize={11}
              fill="#ffd27a"
              className="font-mono"
            >
              {clock(hour)} · {value.toFixed(2)} kW
            </text>
          </g>
        </svg>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
        {series.map((s) => (
          <div key={s.id}>
            <dt className="flex items-center gap-1.5 text-haze-300">
              <svg width="16" height="6" aria-hidden>
                <line x1="0" x2="16" y1="3" y2="3" stroke={s.color} strokeWidth="2" strokeDasharray={s.id === "chosen" ? "4 3" : undefined} />
              </svg>
              {s.name}
            </dt>
            <dd className="mt-0.5 font-mono text-haze-100">
              {s.kwh.toFixed(1)} kWh <span className="text-haze-400">{s.date}</span>
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
