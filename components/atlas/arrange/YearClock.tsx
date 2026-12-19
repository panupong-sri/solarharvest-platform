"use client";

import { useMemo } from "react";
import { ARRANGEMENT_COLOR, css, glow, INK } from "@/lib/atlas/color";
import { smooth } from "@/lib/atlas/compare";
import { clockInsight, NAMES } from "@/lib/atlas/compareInsights";
import type { Arrangement } from "@/lib/atlas/engine";
import { useAtlasStore } from "@/lib/atlas/store";
import { dailyTotals, dayLabel, DAYS, MONTH_START, MONTHS } from "@/lib/hourlyYear";
import { path } from "@/components/wiki/figures/kit";
import { Legend, Panel } from "../ui";

const S = 440;
const C = S / 2;
const HOLE = 58;
const RIM = C - 24;

const point = (day: number, r: number): [number, number] => {
  const a = (day / DAYS) * 2 * Math.PI;
  return [C + Math.sin(a) * r, C - Math.cos(a) * r];
};

/** The year as a clock face: one spoke per day, longer and brighter for more. */
export function YearClock({ name, chosen, fixed }: { name: Arrangement; chosen: number[]; fixed: number[] }) {
  const day = useAtlasStore((s) => s.day);
  const setTime = useAtlasStore((s) => s.setTime);
  const { days, ring, reference, insight } = useMemo(() => {
    const days = dailyTotals(chosen);
    return { days, ring: smooth(days, 21), reference: smooth(dailyTotals(fixed), 21), insight: clockInsight(chosen) };
  }, [chosen, fixed]);
  const top = Math.max(...days, ...reference);
  const r = (v: number) => HOLE + (v / top) * (RIM - HOLE);
  const loop = (v: number[]) => `${path(v.map((k, d) => point(d + 0.5, r(k))))}Z`;

  const spokes = useMemo(
    () =>
      days.map((v, d) => {
        const [a, b] = [point(d + 0.5, HOLE), point(d + 0.5, HOLE + (v / top) * (RIM - HOLE))];
        return <line key={d} x1={a[0].toFixed(1)} y1={a[1].toFixed(1)} x2={b[0].toFixed(1)} y2={b[1].toFixed(1)} stroke={css(glow(0.12 + 0.8 * (v / top)))} strokeWidth={2.2} />;
      }),
    [days, top],
  );

  function turn(e: React.PointerEvent<SVGSVGElement>) {
    if (e.type === "pointermove" && e.buttons === 0) return;
    const b = e.currentTarget.getBoundingClientRect();
    const angle = Math.atan2(e.clientX - b.left - b.width / 2, b.height / 2 - (e.clientY - b.top));
    setTime({ day: Math.floor((((angle / (2 * Math.PI)) * DAYS) % DAYS) + DAYS) % DAYS });
  }
  const hand = point(day + 0.5, RIM + 4);

  return (
    <Panel title="The year as a clock" hint="One spoke per day, January at the top and running clockwise. Drag around it to pick a day for every chart." insight={insight}>
      <div className="mx-auto w-full max-w-[460px]">
        <svg viewBox={`0 0 ${S} ${S}`} className="block h-auto w-full cursor-pointer touch-pan-y select-none" onPointerDown={turn} onPointerMove={turn} role="img" aria-label={`Daily output round the year. ${dayLabel(day)}: ${days[day].toFixed(1)} kWh`}>
          {[0.5, 1].map((k) => (
            <circle key={k} cx={C} cy={C} r={HOLE + k * (RIM - HOLE)} fill="none" stroke={INK.grid} />
          ))}
          {spokes}
          {name !== "fixed" && <path d={loop(reference)} fill="none" stroke={ARRANGEMENT_COLOR.fixed} strokeWidth={2} strokeDasharray="5 4" />}
          <path d={loop(ring)} fill="none" stroke={INK.surface} strokeWidth={5} />
          <path d={loop(ring)} fill="none" stroke="#fff" strokeWidth={2} />
          <line x1={point(day + 0.5, HOLE)[0]} y1={point(day + 0.5, HOLE)[1]} x2={hand[0]} y2={hand[1]} stroke="#3b87d0" strokeWidth={3} />
          <circle cx={hand[0]} cy={hand[1]} r={6} fill="#3b87d0" stroke="#fff" strokeWidth={2} />
          {MONTHS.map((m, i) => {
            const [x, y] = point(MONTH_START[i] + 15, RIM + 14);
            return (
              <text key={m} x={x} y={y} dy="0.32em" textAnchor="middle" fontSize={11} className="max-sm:text-[14px]" fill={INK.text}>
                {m}
              </text>
            );
          })}
          <text x={C} y={C - 12} textAnchor="middle" fontSize={13} fill={INK.text}>
            {dayLabel(day)}
          </text>
          <text x={C} y={C + 12} textAnchor="middle" fontSize={22} fontWeight={600} fill="#fff">
            {days[day].toFixed(1)}
          </text>
          <text x={C} y={C + 28} textAnchor="middle" fontSize={11} className="max-sm:text-[14px]" fill={INK.muted}>
            kWh/kWp
          </text>
        </svg>
      </div>
      <div className="mt-3">
        <Legend
          items={[
            { id: "ring", name: `${NAMES[name]}, three-week average`, color: "#fff" },
            ...(name === "fixed" ? [] : [{ id: "fixed", name: "Fixed", color: ARRANGEMENT_COLOR.fixed, dash: true }]),
          ]}
        />
      </div>
    </Panel>
  );
}
