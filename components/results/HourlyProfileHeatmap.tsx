"use client";

import { Fragment, useRef, useState } from "react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Segmented } from "@/components/wiki/figures/kit";
import { hasHourly, MONTHS } from "@/lib/hourlyYear";
import { outputColor } from "@/lib/outputColor";
import { hoverEnd } from "@/lib/pointer";
import { cn } from "@/lib/utils";
import type { HourlyProfiles } from "@/lib/types";
import { ColorKey, YearCarpet } from "./YearCarpet";

type HoveredCell = { month: string; hour: number; value: number; left: number; top: number; below: boolean };

export function HourlyProfileHeatmap({
  hourlyProfiles,
  hourlyKw,
}: {
  hourlyProfiles: HourlyProfiles;
  hourlyKw?: number[];
}) {
  const [view, setView] = useState<"month" | "day">("month");
  const [hovered, setHovered] = useState<HoveredCell | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const max = Math.max(
    0,
    ...Object.values(hourlyProfiles).flatMap((row) => row)
  );

  return (
    <AnnotatedCard accent="blueprint">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <AnnotationLabel info="hourlyHeatmap">
          Fig. 3 — Hourly generation (kW), {view === "day" ? "every day" : "by month"}
        </AnnotationLabel>
        {hasHourly(hourlyKw) && (
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "month", label: "Monthly average" },
              { value: "day", label: "Every day" },
            ]}
          />
        )}
      </div>
      {view === "day" && hasHourly(hourlyKw) ? (
        <YearCarpet hourlyKw={hourlyKw} hourlyProfiles={hourlyProfiles} />
      ) : (
      <>
      <div ref={containerRef} className="relative overflow-x-auto">
        {hovered && (
          <div
            className={cn(
              "pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap border border-paper-200 bg-white px-2.5 py-1.5 text-xs shadow-md",
              !hovered.below && "-translate-y-full",
            )}
            style={{ left: hovered.left, top: hovered.top }}
          >
            <div className="font-mono text-[10px] tracking-wide text-ink-500 uppercase">
              {hovered.month} {String(hovered.hour).padStart(2, "0")}:00
            </div>
            <div className="font-semibold text-ink-900">{hovered.value.toFixed(2)} kW</div>
          </div>
        )}
        <div className="grid min-w-[640px] grid-cols-[2.5rem_repeat(24,1fr)] gap-px text-[10px]">
          <div />
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="text-center font-mono text-muted-foreground">
              {h % 4 === 0 ? h : ""}
            </div>
          ))}
          {MONTHS.map((label, i) => {
            const month = i + 1;
            const row = hourlyProfiles[String(month)] ?? Array(24).fill(0);
            return (
              <Fragment key={label}>
                <div className="flex items-center font-mono text-muted-foreground">{label}</div>
                {row.map((v, h) => {
                  const isActive = hovered?.month === label && hovered.hour === h;
                  return (
                    <div
                      key={`${label}-${h}`}
                      className={cn(
                        "aspect-square cursor-default transition-[outline] outline outline-1 -outline-offset-1 outline-transparent",
                        isActive && "outline-2 -outline-offset-2 outline-blueprint-600"
                      )}
                      style={{ backgroundColor: outputColor(v, max) }}
                      onPointerEnter={(e) => {
                        if (!containerRef.current) return;
                        const cellRect = e.currentTarget.getBoundingClientRect();
                        const containerRect = containerRef.current.getBoundingClientRect();
                        setHovered({
                          month: label,
                          hour: h,
                          value: v,
                          left: Math.min(
                            containerRef.current.scrollWidth - 48,
                            Math.max(48, cellRect.left - containerRect.left + containerRef.current.scrollLeft + cellRect.width / 2),
                          ),
                          top: i < 2 ? cellRect.bottom - containerRect.top + 8 : cellRect.top - containerRect.top - 8,
                          below: i < 2,
                        });
                      }}
                      {...hoverEnd(() => setHovered(null), false)}
                    />
                  );
                })}
              </Fragment>
            );
          })}
        </div>
      </div>
      <ColorKey max={max} />
      </>
      )}
    </AnnotatedCard>
  );
}
