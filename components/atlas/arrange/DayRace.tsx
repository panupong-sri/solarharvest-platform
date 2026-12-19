"use client";

import { useState } from "react";
import { ARRANGEMENT_COLOR, INK } from "@/lib/atlas/color";
import { ARRANGEMENTS, averageDay } from "@/lib/atlas/compare";
import { NAMES, raceInsight } from "@/lib/atlas/compareInsights";
import type { Arrangement } from "@/lib/atlas/engine";
import { useAtlasStore } from "@/lib/atlas/store";
import { dayCurve, dayLabel, DAYS } from "@/lib/hourlyYear";
import { linear, niceTicks, path } from "@/components/wiki/figures/kit";
import { Choice, clock, Legend, Panel, Slider, useWidth } from "../ui";

const M = { t: 14, r: 12, b: 26, l: 40 };
export type Years = Partial<Record<Arrangement, number[]>>;

export function DayRace({ years, minute, focus, onFocus }: { years: Years; minute: number; focus: Arrangement | null; onFocus: (a: Arrangement | null) => void }) {
  const [ref, width] = useWidth();
  const [view, setView] = useState<"day" | "year">("day");
  const day = useAtlasStore((s) => s.day);
  const hour = useAtlasStore((s) => s.hour);
  const setTime = useAtlasStore((s) => s.setTime);
  const list = ARRANGEMENTS.filter((a) => years[a]);
  const curves = Object.fromEntries(list.map((a) => [a, view === "day" ? dayCurve(years[a]!, day) : averageDay(years[a]!)])) as Years;

  const H = width > 560 ? 360 : 250;
  const iw = width - M.l - M.r;
  const ih = H - M.t - M.b;
  const x = linear(0, 24, 0, iw);
  const top = Math.max(1, ...list.flatMap((a) => curves[a]!));
  const y = linear(0, top, ih, 0);
  const slot = Math.min(23, Math.max(0, hour - minute / 60));
  const at = (v: number[]) => v[Math.floor(slot)] + ((v[Math.floor(slot) + 1] ?? 0) - v[Math.floor(slot)]) * (slot % 1);

  function scrub(e: React.PointerEvent<SVGSVGElement>) {
    if (e.type === "pointermove" && e.buttons === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTime({ hour: Math.min(23.9, Math.max(0, x.invert(e.clientX - r.left - M.l))) });
  }

  return (
    <Panel
      title="Four ways to face the sun"
      hint="Output per kWp through the day, each at its best angle. Drag across the chart to read one moment."
      insight={raceInsight(curves)}
      actions={
        <Choice
          label="Days shown"
          value={view}
          onChange={setView}
          options={[
            { value: "day", label: dayLabel(day) },
            { value: "year", label: "Average day" },
          ]}
        />
      }
    >
      <div ref={ref}>
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`Hourly output: ${list.map((a) => `${NAMES[a]} ${curves[a]!.reduce((s, v) => s + v, 0).toFixed(1)} kWh`).join(", ")}`}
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
            <line x1={x(hour)} x2={x(hour)} y2={ih} stroke="#ffd27a" strokeWidth={1} />
            {list.map((a) => (
              <path
                key={a}
                d={path(curves[a]!.map((v, h) => [x(h + minute / 60), y(v)]))}
                fill="none"
                stroke={ARRANGEMENT_COLOR[a]}
                strokeWidth={focus === a ? 3.5 : 2}
                strokeLinejoin="round"
                strokeDasharray={a === "fixed" ? "5 4" : undefined}
                opacity={focus && focus !== a ? 0.25 : 1}
              />
            ))}
            {list.map((a) => (
              <circle key={a} cx={x(hour)} cy={y(at(curves[a]!))} r={4} fill={ARRANGEMENT_COLOR[a]} stroke={INK.surface} strokeWidth={2} />
            ))}
            <text x={x(hour) + (x(hour) > iw - 60 ? -8 : 8)} y={8} textAnchor={x(hour) > iw - 60 ? "end" : "start"} fontSize={11} fill="#ffd27a" className="font-mono">
              {clock(hour)}
            </text>
          </g>
        </svg>
      </div>
      <div className="mt-2">
        <Legend
          onHover={(id) => onFocus(id as Arrangement | null)}
          items={list.map((a) => ({ id: a, name: NAMES[a], color: ARRANGEMENT_COLOR[a], dash: a === "fixed", note: `${at(curves[a]!).toFixed(2)} kW` }))}
        />
      </div>
      {view === "day" && (
        <div className="mt-4 max-w-md">
          <Slider label="Day of year" value={day} display={dayLabel(day)} min={0} max={DAYS - 1} onChange={(d) => setTime({ day: d })} />
        </div>
      )}
    </Panel>
  );
}
