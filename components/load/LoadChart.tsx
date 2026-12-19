"use client";

import "@/lib/chartSetup";
import { Bar } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";

const options: ChartOptions<"bar"> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: "#ffffff",
      titleColor: "#17202B",
      bodyColor: "#3C4859",
      borderColor: "#D8E1EC",
      borderWidth: 1,
      padding: 10,
      callbacks: { label: (c) => ` ${Number(c.raw).toFixed(2)} kW` },
    },
  },
  scales: {
    y: { beginAtZero: true, grid: { color: "#E9EEF5" }, ticks: { color: "#3C4859", font: { size: 10 } } },
    x: { grid: { display: false }, ticks: { color: "#3C4859", font: { size: 9 }, maxRotation: 45 } },
  },
};

export function LoadChart({ hourly }: { hourly: number[] }) {
  const labels = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);
  const total = hourly.reduce((a, v) => a + v, 0);
  const peak = hourly.length ? Math.max(...hourly) : 0;

  return (
    <AnnotatedCard accent="blueprint">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <AnnotationLabel info="loadChart">Daily load profile</AnnotationLabel>
        <span className="font-mono text-xs text-muted-foreground">
          Total {total.toFixed(1)} kWh · Peak {peak.toFixed(2)} kW
        </span>
      </div>
      <div className="h-56">
        <Bar
          data={{ labels, datasets: [{ data: hourly, backgroundColor: "#2F73B8", borderRadius: 2 }] }}
          options={options}
        />
      </div>
    </AnnotatedCard>
  );
}
