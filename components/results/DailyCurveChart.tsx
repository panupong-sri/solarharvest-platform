"use client";

import { useMemo, useState } from "react";
import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Legend } from "@/components/wiki/figures/kit";
import { averageDailyCurve } from "@/lib/deriveStats";
import { hasHourly, hourBand, MONTHS } from "@/lib/hourlyYear";
import type { HourlyProfiles } from "@/lib/types";
import { GRID, HOUR_LABELS, kw, TICK, TOOLTIP } from "./chartStyle";

const SUN = "#E28A1E";

const options: ChartOptions<"line"> = {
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
      grid: { color: GRID },
      ticks: { color: TICK, font: { size: 10 }, callback: (v) => `${v} kW` },
    },
    x: {
      grid: { display: false },
      ticks: { color: TICK, font: { size: 10 }, maxRotation: 0, autoSkip: false, callback: (_, i) => (i % 4 === 0 ? HOUR_LABELS[i] : "") },
    },
  },
};

export function DailyCurveChart({ hourlyProfiles, hourlyKw }: { hourlyProfiles: HourlyProfiles; hourlyKw?: number[] }) {
  const [month, setMonth] = useState<number | null>(null);
  const average = month == null ? averageDailyCurve(hourlyProfiles) : (hourlyProfiles[String(month + 1)] ?? []);
  const band = useMemo(() => (hasHourly(hourlyKw) ? hourBand(hourlyKw, month) : null), [hourlyKw, month]);
  const edge = { borderWidth: 0, pointRadius: 0, pointHoverRadius: 0, tension: 0.3 };

  return (
    <AnnotatedCard accent="solar">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <AnnotationLabel info="dailyCurve">Fig. 2 — Average daily generation curve</AnnotationLabel>
        <select
          aria-label="Period shown in the daily curve"
          value={month ?? "all"}
          onChange={(e) => setMonth(e.target.value === "all" ? null : Number(e.target.value))}
          className="border border-paper-200 bg-paper-0 px-2 py-1 text-xs text-ink-600"
        >
          <option value="all">All year</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={i}>
              {m}
            </option>
          ))}
        </select>
      </div>
      {band && (
        <Legend
          items={[
            { label: "Average", color: SUN },
            { label: "Range on 8 out of 10 days", color: SUN, kind: "area" },
          ]}
        />
      )}
      <div className="h-56">
        <Line
          data={{
            labels: HOUR_LABELS,
            datasets: [
              ...(band
                ? [
                    { ...edge, label: "Bright day", data: band.high, backgroundColor: "rgba(226,138,30,0.2)", fill: "+1" },
                    { ...edge, label: "Cloudy day", data: band.low, backgroundColor: "transparent", fill: false },
                  ]
                : []),
              {
                label: "Average",
                data: average,
                borderColor: SUN,
                backgroundColor: SUN,
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.3,
                fill: false,
              },
            ],
          }}
          options={options}
        />
      </div>
    </AnnotatedCard>
  );
}
