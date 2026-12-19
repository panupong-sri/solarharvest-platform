"use client";

import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LINE_COLORS = ["#E28A1E", "#1E5690", "#4C9F70", "#B23A48", "#7B5EA7", "#C77D2E"];

const options: ChartOptions<"line"> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: true, labels: { color: "#3C4859", padding: 12 } },
    tooltip: {
      backgroundColor: "#ffffff",
      titleColor: "#17202B",
      bodyColor: "#3C4859",
      borderColor: "#D8E1EC",
      borderWidth: 1,
      padding: 10,
      callbacks: { label: (c) => ` ${c.dataset.label}: ${Number(c.raw).toFixed(1)} kWh` },
    },
  },
  scales: {
    y: { beginAtZero: true, grid: { color: "#E9EEF5" }, ticks: { color: "#3C4859", font: { size: 11 } } },
    x: { grid: { display: false }, ticks: { color: "#3C4859", font: { size: 11 } } },
  },
};

export function ProfileComparisonChart({
  datasets,
}: {
  datasets: { name: string; monthlyKwh: number[] }[];
}) {
  return (
    <AnnotatedCard accent="blueprint">
      <AnnotationLabel className="mb-3 block">Profile comparison — monthly generation</AnnotationLabel>
      <div className="h-64">
        <Line
          data={{
            labels: MONTHS,
            datasets: datasets.map((d, i) => ({
              label: d.name,
              data: d.monthlyKwh,
              borderColor: LINE_COLORS[i % LINE_COLORS.length],
              backgroundColor: "transparent",
              borderWidth: 2.5,
              pointRadius: 3,
              pointHoverRadius: 5,
              tension: 0.35,
            })),
          }}
          options={options}
        />
      </div>
    </AnnotatedCard>
  );
}
