"use client";

import "@/lib/chartSetup";
import { Chart, Doughnut } from "react-chartjs-2";
import type { ChartOptions, ChartData } from "chart.js";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { exportSelfConsumptionCsv } from "@/lib/csvExport";
import type { SelfConsumption } from "@/lib/financial";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const barOptions: ChartOptions<"bar"> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 10 } } },
    tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${Number(c.raw).toLocaleString()} kWh` } },
  },
  scales: {
    x: { stacked: true, grid: { display: false }, ticks: { font: { size: 10 } } },
    y: {
      stacked: true,
      grid: { color: "#E9EEF5" },
      ticks: { font: { size: 10 }, callback: (v) => Number(v).toLocaleString() },
      title: { display: true, text: "kWh" },
    },
  },
};

const donutOptions: ChartOptions<"doughnut"> = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: "62%",
  plugins: {
    legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } },
    tooltip: {
      callbacks: {
        label: (c) => {
          const total = (c.dataset.data as number[]).reduce((a, v) => a + v, 0);
          const pct = total > 0 ? ((Number(c.raw) / total) * 100).toFixed(1) : "0";
          return ` ${c.label}: ${Number(c.raw).toLocaleString()} kWh (${pct}%)`;
        },
      },
    },
  },
};

function StatTile({ label, info, value, unit }: { label: string; info: DefinitionId; value: string; unit: string }) {
  return (
    <div className="border border-paper-200 bg-card p-3">
      <div className="font-mono text-[10px] tracking-wide text-muted-foreground uppercase">
        {label} <InfoTip id={info} />
      </div>
      <div className="mt-1 font-mono text-lg font-semibold text-ink-900">
        {value}
        <span className="ml-1 text-xs font-normal text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}

/** Energy Balance card, ported from pv-calculator.html's Financial tab
 * (~1732-1752, _renderSCChart/_renderSCDonut ~6338-6421). Self-consumption
 * is already computed for revenue-splitting in calculateFinancial — this
 * surfaces that same SelfConsumption breakdown to the user. */
export function EnergyBalanceCard({ sc }: { sc: SelfConsumption }) {
  const annGen = sc.monthly_gen.reduce((a, v) => a + v, 0);
  const annImport = Math.max(0, sc.annual_load - sc.annual_sc);
  const ssPct = sc.annual_load > 0 ? (sc.annual_sc / sc.annual_load) * 100 : 0;
  const scPct = annGen > 0 ? (sc.annual_sc / annGen) * 100 : 0;
  const gridImportByMonth = sc.monthly_load.map((v, i) => Math.max(0, v - sc.monthly_sc[i]));

  // Chart.js mixed bar/line datasets don't fit react-chartjs-2's single-TType
  // generic cleanly — cast through unknown, same as any mixed-type Chart.js config.
  const barData = {
    labels: MONTHS,
    datasets: [
      { type: "bar", label: "From solar", data: sc.monthly_sc, backgroundColor: "rgba(34,197,94,.75)", stack: "load" },
      { type: "bar", label: "Grid import", data: gridImportByMonth, backgroundColor: "rgba(226,74,74,.45)", stack: "load" },
      {
        type: "line",
        label: "PV generation",
        data: sc.monthly_gen,
        borderColor: "#E28A1E",
        backgroundColor: "transparent",
        borderWidth: 2.5,
        pointRadius: 3,
        pointBackgroundColor: "#E28A1E",
        tension: 0.35,
      },
    ],
  } as unknown as ChartData<"bar", number[], string>;

  const donutData: ChartData<"doughnut", number[], string> = {
    labels: ["Direct use", "Exported to grid"],
    datasets: [
      {
        data: [Number(sc.annual_sc.toFixed(0)), Number(sc.annual_export.toFixed(0))],
        backgroundColor: ["rgba(34,197,94,.8)", "rgba(226,138,30,.75)"],
        borderColor: ["#1f9d6b", "#E28A1E"],
        borderWidth: 1.5,
        hoverOffset: 6,
      },
    ],
  };

  return (
    <AnnotatedCard accent="blueprint" className="space-y-4">
      <div className="flex items-center justify-between">
        <AnnotationLabel info="energyBalance">Energy balance</AnnotationLabel>
        <Button type="button" variant="outline" size="sm" onClick={() => exportSelfConsumptionCsv(sc)}>
          ↓ CSV
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Annual load" info="annualLoad" value={sc.annual_load.toLocaleString(undefined, { maximumFractionDigits: 0 })} unit="kWh" />
        <StatTile label="PV generation" info="pvGeneration" value={annGen.toLocaleString(undefined, { maximumFractionDigits: 0 })} unit="kWh" />
        <StatTile label="Self-consumed" info="selfConsumed" value={sc.annual_sc.toLocaleString(undefined, { maximumFractionDigits: 0 })} unit="kWh" />
        <StatTile label="Grid import" info="gridImport" value={annImport.toLocaleString(undefined, { maximumFractionDigits: 0 })} unit="kWh" />
        <StatTile label="Exported" info="exported" value={sc.annual_export.toLocaleString(undefined, { maximumFractionDigits: 0 })} unit="kWh" />
        <StatTile label="Self-sufficiency" info="selfSufficiency" value={ssPct.toFixed(1)} unit="%" />
        <StatTile label="Self-consumption" info="selfConsumption" value={scPct.toFixed(1)} unit="%" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_260px]">
        <div className="h-64">
          <Chart type="bar" data={barData} options={barOptions} />
        </div>
        <div className="h-64">
          <Doughnut data={donutData} options={donutOptions} />
        </div>
      </div>
    </AnnotatedCard>
  );
}
