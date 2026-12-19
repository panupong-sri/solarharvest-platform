"use client";

import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Legend, type LegendItem } from "@/components/wiki/figures/kit";
import type { DurationData } from "@/lib/types";
import { GRID, kw, kwh, TICK, TOOLTIP } from "./chartStyle";

const SUN = "#E28A1E";
const PANELS = "#2F73B8";
const LIMIT = "#17202B";
const hours = (h: number) => `${h.toLocaleString("en-US")} h`;

export function DurationCurve({ data, annualKwh }: { data: DurationData; annualKwh: number }) {
  const clips = data.clipped_hours > 0;
  const peak = data.actual_kw[0];
  const points = (values: number[]) => values.map((y, i) => ({ x: data.hours[i], y }));
  const line = { borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 };

  const legend: LegendItem[] = [
    { label: "Delivered output", color: SUN },
    ...(clips
      ? ([
          { label: "Without the inverter limit", color: PANELS, kind: "dash" },
          { label: "Clipped energy", color: PANELS, kind: "area" },
        ] as LegendItem[])
      : []),
    { label: `Inverter limit, ${kw(data.limit_kw)}`, color: LIMIT, kind: "dash" },
  ];

  return (
    <AnnotatedCard accent="blueprint">
      <AnnotationLabel className="mb-2 block" info="durationCurve">Fig. 5 — Output duration curve</AnnotationLabel>
      <p className="mb-3 text-sm text-ink-600">
        {clips
          ? `The inverters reach their limit for ${hours(data.clipped_hours)} a year. That clips ${kwh(data.clipped_kwh)}, or ${((data.clipped_kwh / (annualKwh + data.clipped_kwh)) * 100).toFixed(1)}% of what they could deliver.`
          : `The inverters never reach their limit. Output peaks at ${kw(peak)}, ${((peak / data.limit_kw) * 100).toFixed(0)}% of their rating.`}
      </p>
      <Legend items={legend} />
      <div className="h-64">
        <Line
          data={{
            datasets: [
              { ...line, label: "Delivered", data: points(data.actual_kw), borderColor: SUN, backgroundColor: SUN },
              ...(clips
                ? [
                    {
                      ...line,
                      label: "Without limit",
                      data: points(data.potential_kw),
                      borderColor: PANELS,
                      borderDash: [5, 4],
                      backgroundColor: "rgba(47,115,184,0.25)",
                      fill: "-1",
                    },
                  ]
                : []),
              {
                ...line,
                label: "Inverter limit",
                data: points(data.hours.map(() => data.limit_kw)),
                borderColor: LIMIT,
                backgroundColor: LIMIT,
                borderWidth: 1,
                borderDash: [2, 3],
                pointHoverRadius: 0,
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
              tooltip: {
                ...TOOLTIP,
                callbacks: {
                  title: (items) => `Reached for ${hours(Number(items[0]?.parsed.x ?? 0) + 1)} a year`,
                  label: (c) => ` ${c.dataset.label}: ${kw(Number(c.parsed.y))}`,
                },
              },
            },
            scales: {
              y: { beginAtZero: true, grid: { color: GRID }, ticks: { color: TICK, font: { size: 10 }, callback: (v) => `${v} kW` } },
              x: {
                type: "linear",
                min: 0,
                max: 8760,
                grid: { display: false },
                title: { display: true, text: "Hours of the year, highest output first", color: TICK, font: { size: 10 } },
                ticks: { color: TICK, font: { size: 10 }, maxRotation: 0, stepSize: 2000, callback: (v) => Number(v).toLocaleString("en-US") },
              },
            },
          }}
        />
      </div>
    </AnnotatedCard>
  );
}
