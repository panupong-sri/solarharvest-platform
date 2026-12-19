"use client";

import "@/lib/chartSetup";
import { Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import type { FinancialRow } from "@/lib/financial";

export function CashflowChart({ rows, netCost }: { rows: FinancialRow[]; netCost: number }) {
  const cumArr = [-netCost, ...rows.map((r) => r.cum)];
  const labels = ["Year 0", ...rows.map((r) => `Y${r.year}`)];

  const options: ChartOptions<"line"> = {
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
        filter: (item) => item.datasetIndex === 0,
        callbacks: { label: (c) => ` ${Number(c.raw).toLocaleString(undefined, { maximumFractionDigits: 0 })} $` },
      },
    },
    scales: {
      y: {
        grid: { color: "#E9EEF5" },
        ticks: { color: "#3C4859", font: { size: 11 }, callback: (v) => `$${(Number(v) / 1000).toFixed(0)}k` },
      },
      x: { grid: { display: false }, ticks: { color: "#3C4859", font: { size: 10 }, maxTicksLimit: 10 } },
    },
  };

  return (
    <AnnotatedCard accent="blueprint">
      <AnnotationLabel className="mb-3 block" info="cashflowChart">Fig. 1 — Cumulative cashflow</AnnotationLabel>
      <div className="h-72">
        <Line
          data={{
            labels,
            datasets: [
              {
                label: "Cumulative cashflow ($)",
                data: cumArr,
                borderColor: "#1F9D6B",
                backgroundColor: "rgba(31,157,107,0.12)",
                borderWidth: 2.5,
                pointRadius: 0,
                tension: 0.3,
                fill: true,
              },
              {
                label: "Break-even",
                data: Array(cumArr.length).fill(0),
                borderColor: "rgba(179,70,47,0.6)",
                borderWidth: 1.5,
                borderDash: [5, 4],
                pointRadius: 0,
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
