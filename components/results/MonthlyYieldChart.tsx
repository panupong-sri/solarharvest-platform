"use client";

import "@/lib/chartSetup";
import { Bar } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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
      callbacks: { label: (c) => ` ${Number(c.raw).toFixed(1)} kWh` },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      grid: { color: "#E9EEF5" },
      ticks: { color: "#3C4859", font: { size: 11 } },
    },
    x: {
      grid: { display: false },
      ticks: { color: "#3C4859", font: { size: 11 } },
    },
  },
};

export function MonthlyYieldChart({ monthlyKwh }: { monthlyKwh: number[] }) {
  return (
    <AnnotatedCard accent="blueprint">
      <AnnotationLabel className="mb-3 block" info="monthlyChart">Fig. 1 — Monthly generation</AnnotationLabel>
      <div className="h-64">
        <Bar
          data={{
            labels: MONTHS,
            datasets: [
              {
                label: "Monthly generation",
                data: monthlyKwh,
                backgroundColor: "#E28A1E",
                hoverBackgroundColor: "#C06A0E",
                borderRadius: 2,
              },
            ],
          }}
          options={options}
        />
      </div>
    </AnnotatedCard>
  );
}
