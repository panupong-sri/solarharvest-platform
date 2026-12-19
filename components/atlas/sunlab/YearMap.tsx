"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { change, CHANGE_GRADIENT, glow, GLOW_GRADIENT, INK } from "@/lib/atlas/color";
import { useAtlasStore } from "@/lib/atlas/store";
import { dailyTotals, dayLabel, DAYS, MONTH_START, MONTHS } from "@/lib/hourlyYear";
import { yearInsight } from "@/lib/atlas/insights";
import { Choice, Panel, ScaleKey, TextButton } from "../ui";

const STRIP = 54;

export function YearMap({
  hourly,
  baseline,
  baselineName,
  minute,
  peak,
  pinned,
  onPin,
}: {
  hourly: number[];
  baseline: number[];
  baselineName: string;
  minute: number;
  peak: number;
  pinned: boolean;
  onPin: (pin: boolean) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<"output" | "change">("output");
  const { day, hour, setTime } = useAtlasStore();
  // Fixed range, so colours stay comparable while angles change.
  const span = peak * 0.4;

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const image = ctx.createImageData(DAYS, 24);
    for (let i = 0; i < hourly.length; i++) {
      const [r, g, b] = view === "output" ? glow(hourly[i] / peak) : change((hourly[i] - baseline[i]) / span);
      const at = ((i % 24) * DAYS + Math.floor(i / 24)) * 4;
      image.data[at] = r;
      image.data[at + 1] = g;
      image.data[at + 2] = b;
      image.data[at + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [hourly, baseline, view, peak, span]);

  const strip = useMemo(() => {
    const now = dailyTotals(hourly);
    const then = dailyTotals(baseline);
    return { now, then, top: Math.max(...now, ...then) };
  }, [hourly, baseline]);
  const insight = useMemo(() => yearInsight(hourly), [hourly]);
  const line = (v: number[]) => v.map((k, d) => `${d ? "L" : "M"}${d + 0.5},${(STRIP - (k / strip.top) * (STRIP - 4)).toFixed(1)}`).join("");

  const slot = day * 24 + Math.min(23, Math.max(0, Math.round(hour - minute / 60)));
  const diff = hourly[slot] - baseline[slot];

  function pick(e: React.PointerEvent<HTMLDivElement>) {
    if (e.type === "pointermove" && e.buttons === 0 && e.pointerType === "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number, hi: number) => Math.min(hi, Math.max(0, v));
    setTime({
      day: clamp(Math.floor(((e.clientX - r.left) / r.width) * DAYS), DAYS - 1),
      hour: clamp(((e.clientY - r.top) / r.height) * 24, 23.9),
    });
  }

  return (
    <Panel
      title="Every hour of the year"
      insight={insight}
      hint={
        view === "output"
          ? "365 days across, 24 hours down. Change an angle, type or tracker and watch the colours move. Click or drag to pick a day and hour."
          : `Amber hours make more than the baseline and blue hours make less. Baseline: ${baselineName}.`
      }
      actions={
        <div className="flex flex-wrap gap-2">
          <Choice
            label="Heatmap colours"
            value={view}
            onChange={setView}
            options={[
              { value: "output", label: "Output" },
              { value: "change", label: "Change from baseline" },
            ]}
          />
          <TextButton onClick={() => onPin(!pinned)}>{pinned ? "Reset baseline" : "Use current as baseline"}</TextButton>
        </div>
      }
    >
      <div className="overflow-x-auto">
        <div className="min-w-[620px] pl-9">
          <svg viewBox={`0 0 ${DAYS} ${STRIP}`} preserveAspectRatio="none" className="block h-[54px] w-full" aria-hidden>
            <path d={`${line(strip.now)}L${DAYS},${STRIP}L0,${STRIP}Z`} fill="#d98a1f" opacity={0.35} />
            <path d={line(strip.now)} fill="none" stroke="#d98a1f" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
            {view === "change" && <path d={line(strip.then)} fill="none" stroke={INK.text} strokeWidth={1} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />}
          </svg>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Day of the year"
            aria-valuemin={1}
            aria-valuemax={DAYS}
            aria-valuenow={day + 1}
            aria-valuetext={`${dayLabel(day)}, ${strip.now[day].toFixed(1)} kWh`}
            onPointerDown={pick}
            onPointerMove={pick}
            onKeyDown={(e) => {
              const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5], PageUp: [-30, 0], PageDown: [30, 0] }[e.key];
              if (!by) return;
              e.preventDefault();
              setTime({ day: (day + by[0] + DAYS) % DAYS, hour: Math.min(23.5, Math.max(0, hour + by[1])) });
            }}
            className="relative h-56 cursor-crosshair touch-pan-x touch-pan-y -outline-offset-2 focus-visible:outline-2 focus-visible:outline-solar-300"
          >
            <canvas ref={canvas} width={DAYS} height={24} className="block h-full w-full" style={{ imageRendering: "pixelated" }} />
            <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-haze-100/80" style={{ left: `${((day + 0.5) / DAYS) * 100}%` }} />
            <div aria-hidden className="pointer-events-none absolute inset-x-0 h-px bg-haze-100/50" style={{ top: `${(hour / 24) * 100}%` }} />
            <div
              aria-hidden
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-night-900 bg-[#ffd27a]"
              style={{ left: `${((day + 0.5) / DAYS) * 100}%`, top: `${(hour / 24) * 100}%` }}
            />
            {[0, 6, 12, 18].map((h) => (
              <span key={h} aria-hidden className="absolute right-full mr-2 font-mono text-[11px] leading-none text-haze-400" style={{ top: `${(h / 24) * 100}%` }}>
                {String(h).padStart(2, "0")}h
              </span>
            ))}
          </div>
          <div aria-hidden className="relative mt-1.5 h-4 font-mono text-[11px] text-haze-400">
            {MONTHS.map((m, i) => (
              <span key={m} className="absolute border-l border-night-600 pl-1" style={{ left: `${(MONTH_START[i] / DAYS) * 100}%` }}>
                {m}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {view === "output" ? (
          <ScaleKey gradient={GLOW_GRADIENT} from="0" to={`${peak.toFixed(1)} kW`} />
        ) : (
          <ScaleKey gradient={CHANGE_GRADIENT} from={`−${span.toFixed(2)}`} to={`+${span.toFixed(2)} kW`} />
        )}
        <span className="font-mono text-xs text-haze-300">
          {dayLabel(day)}: {strip.now[day].toFixed(1)} kWh
          {view === "change" && ` · this hour ${diff < 0 ? "−" : "+"}${Math.abs(diff).toFixed(2)} kW`}
        </span>
      </div>
    </Panel>
  );
}
