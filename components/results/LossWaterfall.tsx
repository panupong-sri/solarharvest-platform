"use client";

import { Fragment } from "react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import type { LossStage } from "@/lib/types";
import { cn } from "@/lib/utils";
import { kwh } from "./chartStyle";

const LABEL: Record<Exclude<LossStage["id"], "ideal">, { name: string; why: string }> = {
  reflection: { name: "Reflection", why: "Light bounces off the glass when the sun strikes at a low angle." },
  low_light: { name: "Low light", why: "Panel efficiency changes slightly when sunlight is weaker than in the rating test." },
  heat: { name: "Heat", why: "Panels lose voltage as cells warm above 25 °C." },
  inverter: { name: "Inverter conversion", why: "Energy used turning DC into AC." },
  clipping: { name: "Inverter clipping", why: "Output above the inverter's AC limit is lost." },
  row_shading: { name: "Row shading", why: "Rows shade each other when the sun is low." },
};

const HATCH = "repeating-linear-gradient(45deg, #1F9D6B 0 3px, #BFE3D3 3px 6px)";

export function LossWaterfall({ stages, trackerRows }: { stages: LossStage[]; trackerRows: boolean }) {
  const ideal = stages[0].kwh;
  const delivered = stages[stages.length - 1].kwh;
  if (!(ideal > 0)) return null;
  const pct = (v: number) => (v / ideal) * 100;

  const steps = stages.slice(1).map((s, i) => {
    const from = stages[i].kwh;
    const meta = LABEL[s.id as keyof typeof LABEL];
    const change = s.kwh - from;
    // Too small to show at one decimal: report it as none, not "−0.0%".
    return { ...meta, from, to: s.kwh, change: Math.abs(pct(change)) < 0.05 ? 0 : change };
  });
  const largest = steps.reduce((a, s) => (s.change < a.change ? s : a));

  const rows = [
    { name: "Ideal output", why: "The sunlight reaching the panels, converted at their rated efficiency.", from: 0, to: ideal, change: null },
    ...steps,
    { name: "Delivered", why: "Energy that leaves the inverters. Its share of the ideal is the performance ratio.", from: 0, to: delivered, change: null },
  ];

  return (
    <AnnotatedCard accent="solar">
      <AnnotationLabel className="mb-2 block" info="lossWaterfall">Fig. 4 — Energy losses, from sunlight to grid</AnnotationLabel>
      <p className="mb-4 text-sm text-ink-600">
        {`${pct(delivered).toFixed(1)}% of the ideal output reaches the grid. `}
        {largest.change < 0 && `${largest.name} is the largest loss, at ${pct(-largest.change).toFixed(1)}%.`}
      </p>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 text-xs">
        {rows.map((r, i) => {
          const total = r.change === null;
          const none = r.change === 0;
          const gain = !total && r.change! > 0;
          const left = pct(Math.min(r.from, r.to));
          const width = pct(Math.abs(r.to - r.from));
          return (
            <Fragment key={r.name}>
              <div className={cn("py-1 text-right", total ? "font-semibold text-ink-900" : "text-ink-600")}>{r.name}</div>
              <div tabIndex={0} onClick={(e) => e.currentTarget.focus()} aria-label={`${r.name}: ${r.why}`} className="group/bar relative h-8 border-l border-paper-300 outline-none focus-visible:bg-paper-50 hover:bg-paper-50">
                <div
                  className={cn("absolute top-1.5 h-5 min-w-[2px] rounded-[2px]", none && "hidden")}
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    background: gain ? HATCH : !total ? "#B3462F" : i === 0 ? "#2F73B8" : "#E28A1E",
                  }}
                />
                {i < rows.length - 1 && (
                  <div aria-hidden className="absolute top-[26px] h-3 border-l border-dashed border-ink-400" style={{ left: `${pct(r.to)}%` }} />
                )}
                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 hidden w-56 max-w-full -translate-x-1/2 border border-paper-200 bg-white px-2.5 py-1.5 text-ink-600 shadow-md group-hover/bar:block group-focus-visible/bar:block pointer-coarse:group-focus/bar:block">
                  <div className="font-semibold text-ink-900">{r.name}</div>
                  {r.why}
                </div>
              </div>
              <div className="text-right font-mono whitespace-nowrap text-ink-900">
                {none ? "none" : total ? `${pct(r.to).toFixed(1)}%` : `${gain ? "+" : "−"}${pct(Math.abs(r.change!)).toFixed(1)}%`}
                <span className="block text-[10px] text-muted-foreground">
                  {none ? "" : total ? kwh(r.to) : `${gain ? "+" : "−"}${kwh(Math.abs(r.change!))}`}
                </span>
              </div>
            </Fragment>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Dirt, wiring and module mismatch are not simulated here, so a real system delivers somewhat less.
        {trackerRows && " Light given up to avoid row shading is already left out of the ideal output."}
      </p>
    </AnnotatedCard>
  );
}
