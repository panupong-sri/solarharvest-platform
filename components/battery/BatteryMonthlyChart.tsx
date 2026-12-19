"use client";

import "@/lib/chartSetup";
import { Bar } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function BatteryMonthlyChart({
  baselineImport,
  recImport,
  recCap,
}: {
  baselineImport: number[];
  recImport: number[];
  recCap: number;
}) {
  const options: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top", labels: { color: "#3C4859", boxWidth: 12, padding: 14, font: { size: 11 } } },
      tooltip: {
        backgroundColor: "#ffffff",
        titleColor: "#17202B",
        bodyColor: "#3C4859",
        borderColor: "#D8E1EC",
        borderWidth: 1,
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: "#3C4859" } },
      y: {
        title: { display: true, text: "Grid import (kWh)", color: "#3C4859", font: { size: 11 } },
        ticks: { color: "#3C4859" },
        grid: { color: "#E9EEF5" },
        min: 0,
      },
    },
  };

  return (
    <AnnotatedCard accent="solar">
      <AnnotationLabel className="mb-3 block" info="batteryImportChart">Fig. 2 — Monthly grid import, with vs. without battery</AnnotationLabel>
      <div className="h-72">
        <Bar
          data={{
            labels: MONTHS,
            datasets: [
              {
                label: "Without battery",
                data: baselineImport.map((v) => Math.round(v)),
                backgroundColor: "rgba(179,70,47,0.55)",
              },
              {
                label: `With ${recCap.toFixed(1)} kWh battery`,
                data: recImport.map((v) => Math.round(v)),
                backgroundColor: "rgba(31,157,107,0.55)",
              },
            ],
          }}
          options={options}
        />
      </div>
    </AnnotatedCard>
  );
}
