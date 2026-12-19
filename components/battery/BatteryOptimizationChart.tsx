"use client";

import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import type { SweepPoint } from "@/lib/battery";

export function BatteryOptimizationChart({ sweep, kneeIdx }: { sweep: SweepPoint[]; kneeIdx: number }) {
  const labels = sweep.map((s) => s.cap);
  const ssArr = sweep.map((s) => Number(s.selfSufficiency.toFixed(2)));
  const savArr = sweep.map((s) => Number(Math.max(s.saving, 0).toFixed(1)));
  const recCap = sweep[kneeIdx].cap;

  const options: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { position: "top", labels: { color: "#3C4859", boxWidth: 12, padding: 14, font: { size: 11 } } },
      tooltip: {
        backgroundColor: "#ffffff",
        titleColor: "#17202B",
        bodyColor: "#3C4859",
        borderColor: "#D8E1EC",
        borderWidth: 1,
        callbacks: { title: (v) => `${v[0].label} kWh battery` },
      },
    },
    scales: {
      x: {
        title: { display: true, text: "Battery size (kWh)", color: "#3C4859", font: { size: 11 } },
        ticks: { color: "#3C4859", maxTicksLimit: 11 },
        grid: { display: false },
      },
      y: {
        type: "linear",
        position: "left",
        min: 0,
        max: 100,
        title: { display: true, text: "Self-sufficiency (%)", color: "#1F9D6B", font: { size: 11 } },
        ticks: { color: "#1F9D6B" },
        grid: { color: "#E9EEF5" },
      },
      y1: {
        type: "linear",
        position: "right",
        min: 0,
        title: { display: true, text: "Annual saving ($)", color: "#E28A1E", font: { size: 11 } },
        ticks: { color: "#E28A1E" },
        grid: { drawOnChartArea: false },
      },
    },
  };

  return (
    <AnnotatedCard accent="blueprint">
      <AnnotationLabel className="mb-3 block" info="batterySweepChart">
        Fig. 1 — Battery size optimization · recommended {recCap.toFixed(1)} kWh
      </AnnotationLabel>
      <div className="h-72">
        <Line
          data={{
            labels,
            datasets: [
              {
                label: "Self-sufficiency (%)",
                data: ssArr,
                yAxisID: "y",
                borderColor: "#1F9D6B",
                backgroundColor: "rgba(31,157,107,0.08)",
                tension: 0.3,
                pointRadius: (ctx) => (ctx.dataIndex === kneeIdx ? 5 : 1.5),
                pointBackgroundColor: "#1F9D6B",
              },
              {
                label: "Annual saving ($)",
                data: savArr,
                yAxisID: "y1",
                borderColor: "#E28A1E",
                backgroundColor: "rgba(226,138,30,0.08)",
                tension: 0.3,
                pointRadius: 1.5,
              },
            ],
          }}
          options={options}
        />
      </div>
    </AnnotatedCard>
  );
}
