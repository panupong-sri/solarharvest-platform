"use client";

import { useState } from "react";
import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import { computePreviewHourly, computeAnnualPreview, LP_MONTH_NAMES } from "@/lib/battery";
import type { HourlyProfiles } from "@/lib/types";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

const MONTH_TABS = [...LP_MONTH_NAMES.map((m) => m.slice(0, 3)), "Avg"];

function StatRow({
  title,
  stats,
}: {
  title: string;
  stats: { label: string; info: DefinitionId; value: string; unit: string; note: string; color?: "positive" | "negative" }[];
}) {
  return (
    <div>
      <p className="mb-2 font-mono text-[10px] tracking-wide text-muted-foreground uppercase">{title}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="border border-paper-200 bg-card p-3">
            <div className="font-mono text-[10px] tracking-wide text-muted-foreground uppercase">
              {s.label} <InfoTip id={s.info} />
            </div>
            <div
              className={cn(
                "mt-1 font-mono text-lg font-semibold",
                s.color === "positive" ? "text-positive" : s.color === "negative" ? "text-negative" : "text-ink-900"
              )}
            >
              {s.value}
              <span className="ml-1 text-xs font-normal text-muted-foreground">{s.unit}</span>
            </div>
            <div className="mt-0.5 text-xs text-ink-500">{s.note}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Pre-optimizer "Solar & Load Preview" card, ported from pv-calculator.html's
 * bat-preview-card (~2331-2383) and setPreviewMonth/_renderBatPreview
 * (~8916-9109) — lets users sanity-check generation vs. load shape before
 * committing to a battery sweep. */
export function SolarLoadPreview({ hourlyProfiles, lpHourly, lpMonthly }: { hourlyProfiles: HourlyProfiles; lpHourly: number[]; lpMonthly: number[] }) {
  const [month, setMonth] = useState(12); // 0-11 = Jan-Dec, 12 = annual average

  const preview = computePreviewHourly(hourlyProfiles, lpHourly, lpMonthly, month);
  const annual = computeAnnualPreview(hourlyProfiles, lpHourly, lpMonthly);
  const hLabels = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

  const options: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { position: "top", labels: { boxWidth: 12, padding: 14, font: { size: 11 } } },
      tooltip: {
        callbacks: {
          title: (items) => `${items[0].label} · ${month === 12 ? "Annual average (all months)" : LP_MONTH_NAMES[month]}`,
          footer: (items) => {
            const g = Number(items.find((i) => i.datasetIndex === 0)?.raw ?? 0);
            const l = Number(items.find((i) => i.datasetIndex === 1)?.raw ?? 0);
            const d = g - l;
            return d >= 0
              ? `Excess: +${d.toFixed(2)} kW → export / battery charge`
              : `Deficit: ${Math.abs(d).toFixed(2)} kW → grid / battery discharge`;
          },
        },
      },
    },
    scales: {
      x: { ticks: { maxTicksLimit: 13, font: { size: 10 } } },
      y: {
        title: { display: true, text: "kW (average for hour)" },
        grid: { color: "#E9EEF5" },
        min: 0,
      },
    },
  };

  return (
    <AnnotatedCard accent="blueprint" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AnnotationLabel info="solarLoadPreview">
          Solar & load preview{" "}
          <span className="font-normal normal-case text-ink-400">
            — {month === 12 ? "Annual average (all months)" : LP_MONTH_NAMES[month]}
          </span>
        </AnnotationLabel>
        <div className="flex flex-wrap gap-1">
          {MONTH_TABS.map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => setMonth(i)}
              className={cn(
                "border px-1.5 py-1 font-mono text-[10px] uppercase",
                month === i ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-64">
        <Line
          data={{
            labels: hLabels,
            datasets: [
              {
                label: "PV generation (kW)",
                data: preview.genArr,
                borderColor: "#E28A1E",
                backgroundColor: "rgba(226,138,30,0.18)",
                fill: "origin",
                tension: 0.35,
                pointRadius: 2,
                pointHoverRadius: 5,
              },
              {
                label: "Load (kW)",
                data: preview.loadArr,
                borderColor: "#1E5690",
                backgroundColor: "transparent",
                borderWidth: 2.5,
                fill: false,
                tension: 0.35,
                pointRadius: 2,
                pointHoverRadius: 5,
              },
            ],
          }}
          options={options}
        />
      </div>

      <StatRow
        title={month === 12 ? "Annual average day" : `${LP_MONTH_NAMES[month]} — typical day`}
        stats={[
          { label: "Excess solar", info: "excessSolar", value: Math.round(preview.excess).toLocaleString(), unit: "kWh", note: "available for battery", color: preview.excess > 0 ? "positive" : undefined },
          { label: "Deficit", info: "deficit", value: Math.round(preview.deficit).toLocaleString(), unit: "kWh", note: "battery / grid needed", color: preview.deficit > 0 ? "negative" : undefined },
          { label: "Self-suff.", info: "previewSelfSufficiency", value: `${preview.selfSuff.toFixed(1)}%`, unit: "no battery", note: "direct solar use only" },
          { label: "Gen / load", info: "genLoadRatio", value: `${preview.genRatio.toFixed(2)}×`, unit: "", note: preview.genRatio >= 1 ? "solar surplus" : "solar shortage" },
        ]}
      />

      <StatRow
        title="Full year"
        stats={[
          { label: "Annual excess", info: "annualExcess", value: Math.round(annual.annExcess).toLocaleString(), unit: "kWh/yr", note: "battery can absorb up to this", color: "positive" },
          { label: "Annual deficit", info: "annualDeficit", value: Math.round(annual.annDeficit).toLocaleString(), unit: "kWh/yr", note: "battery can cover up to this", color: "negative" },
          { label: "Baseline self-suff.", info: "previewSelfSufficiency", value: `${annual.selfSuff.toFixed(1)}%`, unit: "no battery", note: "direct solar consumption" },
          { label: "Solar / load", info: "genLoadRatio", value: `${annual.genRatio.toFixed(2)}×`, unit: "annual ratio", note: annual.genRatio >= 1 ? "sufficient solar" : "more solar needed" },
        ]}
      />
    </AnnotatedCard>
  );
}
