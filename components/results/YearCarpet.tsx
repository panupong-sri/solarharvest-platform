"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import { Legend } from "@/components/wiki/figures/kit";
import { dailyTotals, dayCurve, dayLabel, DAYS, MONTH_START, monthOf, MONTHS } from "@/lib/hourlyYear";
import { OUTPUT_GRADIENT, outputRgb } from "@/lib/outputColor";
import type { HourlyProfiles } from "@/lib/types";
import { GRID, HOUR_LABELS, kw, kwh, TICK, TOOLTIP } from "./chartStyle";

const SUN = "#E28A1E";
const AVERAGE = "#2F73B8";
const KEY_STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -30, PageDown: 30, Home: -DAYS, End: DAYS };

export function ColorKey({ max }: { max: number }) {
  return (
    <div className="mt-3 flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
      <span>0</span>
      <span aria-hidden className="h-2 w-32 border border-paper-200" style={{ background: OUTPUT_GRADIENT }} />
      <span>{kw(max)}</span>
    </div>
  );
}

/** Every hour of the year: days across, hours down. The chosen day is drawn
 * as a curve underneath. */
export function YearCarpet({ hourlyKw, hourlyProfiles }: { hourlyKw: number[]; hourlyProfiles: HourlyProfiles }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { totals, max, best, worst } = useMemo(() => {
    const totals = dailyTotals(hourlyKw);
    return {
      totals,
      max: hourlyKw.reduce((a, v) => Math.max(a, v), 0),
      best: totals.indexOf(Math.max(...totals)),
      worst: totals.indexOf(Math.min(...totals)),
    };
  }, [hourlyKw]);
  const [picked, setPicked] = useState<number | null>(null);
  const day = picked ?? best;
  const month = monthOf(day);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const image = ctx.createImageData(DAYS, 24);
    hourlyKw.forEach((v, i) => {
      const at = ((i % 24) * DAYS + Math.floor(i / 24)) * 4;
      image.data.set([...outputRgb(v, max), 255], at);
    });
    ctx.putImageData(image, 0, 0);
  }, [hourlyKw, max]);

  const clamp = (d: number) => Math.min(DAYS - 1, Math.max(0, d));
  function pick(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    setPicked(clamp(Math.floor(((e.clientX - r.left) / r.width) * DAYS)));
  }

  return (
    <div>
      <div className="overflow-x-auto pt-1">
        <div className="min-w-[560px] pl-8">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Day of the year"
            aria-valuemin={1}
            aria-valuemax={DAYS}
            aria-valuenow={day + 1}
            aria-valuetext={`${dayLabel(day)}, ${kwh(totals[day])}`}
            className="relative h-48 cursor-crosshair -outline-offset-2 focus-visible:outline-2 focus-visible:outline-blueprint-600"
            onPointerMove={pick}
            onPointerDown={pick}
            onKeyDown={(e) => {
              const step = KEY_STEP[e.key];
              if (step === undefined) return;
              e.preventDefault();
              setPicked(clamp(day + step));
            }}
          >
            <canvas ref={canvasRef} width={DAYS} height={24} className="block h-full w-full" style={{ imageRendering: "pixelated" }} />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-[5px] -translate-x-1/2 border-x border-blueprint-600"
              style={{ left: `${((day + 0.5) / DAYS) * 100}%` }}
            />
            {[0, 6, 12, 18].map((h) => (
              <span
                key={h}
                aria-hidden
                className="absolute right-full mr-1.5 font-mono text-[10px] leading-none text-muted-foreground"
                style={{ top: `${(h / 24) * 100}%` }}
              >
                {String(h).padStart(2, "0")}h
              </span>
            ))}
          </div>
          <div aria-hidden className="relative mt-1.5 h-4 font-mono text-[10px] text-muted-foreground">
            {MONTHS.map((m, i) => (
              <span key={m} className="absolute border-l border-paper-300 pl-1" style={{ left: `${(MONTH_START[i] / DAYS) * 100}%` }}>
                {m}
              </span>
            ))}
          </div>
        </div>
      </div>
      <ColorKey max={max} />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-ink-600">
          <span className="font-mono font-semibold text-ink-900">{dayLabel(day)}</span> · {kwh(totals[day])}
          {day === best && " · best day of the year"}
          {day === worst && " · lowest day of the year"}
        </div>
        <div className="flex gap-2">
          {[
            { label: "Best day", to: best },
            { label: "Lowest day", to: worst },
          ].map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => setPicked(b.to)}
              className="border border-paper-200 bg-paper-0 px-2.5 py-1 text-xs text-ink-600 hover:bg-paper-50"
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2">
        <Legend
          items={[
            { label: dayLabel(day), color: SUN },
            { label: `${MONTHS[month]} average`, color: AVERAGE, kind: "dash" },
          ]}
        />
      </div>
      <div className="h-44">
        <Line
          data={{
            labels: HOUR_LABELS,
            datasets: [
              {
                label: dayLabel(day),
                data: dayCurve(hourlyKw, day),
                borderColor: SUN,
                backgroundColor: SUN,
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
              },
              {
                label: `${MONTHS[month]} average`,
                data: hourlyProfiles[String(month + 1)] ?? [],
                borderColor: AVERAGE,
                backgroundColor: AVERAGE,
                borderWidth: 2,
                borderDash: [5, 4],
                pointRadius: 0,
                pointHoverRadius: 4,
              },
            ],
          }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
              legend: { display: false },
              tooltip: { ...TOOLTIP, callbacks: { label: (c) => ` ${c.dataset.label}: ${kw(Number(c.raw))}` } },
            },
            scales: {
              y: {
                beginAtZero: true,
                // Fixed, so days can be compared while moving across the year.
                suggestedMax: max,
                grid: { color: GRID },
                ticks: { color: TICK, font: { size: 10 }, maxTicksLimit: 5, callback: (v) => `${v} kW` },
              },
              x: {
                grid: { display: false },
                ticks: { color: TICK, font: { size: 10 }, maxRotation: 0, autoSkip: false, callback: (_, i) => (i % 4 === 0 ? HOUR_LABELS[i] : "") },
              },
            },
          }}
        />
      </div>
    </div>
  );
}
