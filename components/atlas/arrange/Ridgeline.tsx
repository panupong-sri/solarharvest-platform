"use client";

import { useMemo } from "react";
import { ARRANGEMENT_COLOR, css, glow, INK } from "@/lib/atlas/color";
import { monthCurves } from "@/lib/atlas/compare";
import { NAMES, ridgeInsight } from "@/lib/atlas/compareInsights";
import type { Arrangement } from "@/lib/atlas/engine";
import { useAtlasStore } from "@/lib/atlas/store";
import { MONTH_START, monthOf, MONTHS } from "@/lib/hourlyYear";
import { linear, path } from "@/components/wiki/figures/kit";
import { Panel, useWidth } from "../ui";

const ROW = 33;
const PEAK = 88;
const M = { t: PEAK - ROW + 8, r: 62, b: 24, l: 40 };

/** Twelve average days stacked like hills, against fixed panels. */
export function Ridgeline({ name, chosen, fixed, minute }: { name: Arrangement; chosen: number[]; fixed: number[]; minute: number }) {
  const [ref, width] = useWidth(520);
  const month = useAtlasStore((s) => monthOf(s.day));
  const setTime = useAtlasStore((s) => s.setTime);
  const [a, b] = useMemo(() => [monthCurves(chosen), monthCurves(fixed)], [chosen, fixed]);
  const top = Math.max(...a.flat(), ...b.flat());
  const iw = width - M.l - M.r;
  const x = linear(0, 24, 0, iw);
  const h = linear(0, top, 0, PEAK);
  const H = M.t + 12 * ROW + M.b;
  const days = a.map((m) => m.reduce((s, v) => s + v, 0));
  const best = Math.max(...days);
  const line = (v: number[]) => path(v.map((k, i) => [x(i + minute / 60), -h(k)]));

  return (
    <Panel
      title="The shape of every month"
      hint={`Average day in each month for ${NAMES[name].toLowerCase()}, brighter where it makes more.${name === "fixed" ? "" : " The dashed line is fixed panels."} Click a month to send every chart there.`}
      insight={ridgeInsight(name, a, b)}
    >
      <div ref={ref}>
        <svg width={width} height={H} role="img" aria-label={days.map((d, m) => `${MONTHS[m]} ${d.toFixed(1)} kWh`).join(", ")} className="block">
          {a.map((curve, m) => {
            const on = m === month;
            const pts = line(curve);
            const first = x(minute / 60);
            const last = x(23 + minute / 60);
            return (
              <g key={m} transform={`translate(${M.l},${M.t + (m + 1) * ROW})`} className="cursor-pointer" onClick={() => setTime({ day: MONTH_START[m] + 14 })}>
                <path d={`${pts}L${last},0L${first},0Z`} fill={css(glow(0.12 + (days[m] / best) * 0.68))} fillOpacity={0.9} />
                <path d={pts} fill="none" stroke={on ? "#fff" : "#ffd88a"} strokeWidth={on ? 2.2 : 1.2} />
                {name !== "fixed" && <path d={line(b[m])} fill="none" stroke={ARRANGEMENT_COLOR.fixed} strokeWidth={1.3} strokeDasharray="4 3" />}
                <line x2={iw} stroke={INK.surface} strokeWidth={1} />
                <text x={-8} y={-4} textAnchor="end" fontSize={12} fontWeight={on ? 600 : 400} fill={on ? "#fff" : INK.text}>
                  {MONTHS[m]}
                </text>
                <text x={iw + 8} y={-4} fontSize={11} fill={on ? "#fff" : INK.muted} className="font-mono">
                  {days[m].toFixed(1)} kWh
                </text>
                <rect x={-M.l} y={-ROW} width={width} height={ROW} fill="transparent" />
              </g>
            );
          })}
          {[0, 4, 8, 12, 16, 20, 24].map((t) => (
            <text key={t} x={M.l + x(t)} y={H - 6} textAnchor="middle" fontSize={11} fill={INK.muted} className="font-mono">
              {String(t).padStart(2, "0")}
            </text>
          ))}
        </svg>
      </div>
    </Panel>
  );
}
