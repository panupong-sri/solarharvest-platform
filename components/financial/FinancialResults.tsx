"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { CashflowChart } from "./CashflowChart";
import type { FinancialResult } from "@/lib/financial";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

export function FinancialResults({ result, netCost, lifeYears }: { result: FinancialResult; netCost: number; lifeYears: number }) {
  const [showTable, setShowTable] = useState(false);
  const { rows, npv, irr, lcoe, payback } = result;

  const metrics: { label: string; info: DefinitionId; value: string }[] = [
    { label: "Simple payback", info: "financialPayback", value: payback != null ? `${payback.toFixed(1)} yr` : `> ${lifeYears} yr` },
    { label: "NPV", info: "npv", value: `$${(npv / 1000).toFixed(1)}k` },
    { label: "IRR", info: "irr", value: irr != null ? `${(irr * 100).toFixed(1)}%` : "—" },
    { label: "LCOE", info: "lcoe", value: lcoe != null ? `$${lcoe.toFixed(3)}` : "—" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className="border border-paper-200 bg-card p-4">
            <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
              {m.label} <InfoTip id={m.info} />
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-ink-900">{m.value}</div>
          </div>
        ))}
      </div>

      <CashflowChart rows={rows} netCost={netCost} />

      <AnnotatedCard accent="solar">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="flex flex-1 items-center text-left justify-between font-mono text-xs tracking-wide text-ink-600 uppercase"
          >
            Year-by-year cashflow table
            {showTable ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          <InfoTip id="cashflowTable" />
        </div>
        {showTable && (
          <div className="mt-3 max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b border-paper-200 text-left text-muted-foreground">
                  <th className="py-1.5 pr-2">Year</th>
                  <th className="py-1.5 pr-2">Gen (kWh)</th>
                  <th className="py-1.5 pr-2">Rate ($/kWh)</th>
                  <th className="py-1.5 pr-2">Revenue</th>
                  <th className="py-1.5 pr-2">O&amp;M</th>
                  <th className="py-1.5 pr-2">Net</th>
                  <th className="py-1.5">Cumulative</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {rows.map((r) => {
                  const isBreak = payback != null && r.year === Math.max(1, Math.ceil(payback)) && r.cum >= 0;
                  return (
                    <tr key={r.year} className={isBreak ? "bg-positive/10 font-semibold" : "border-b border-paper-100"}>
                      <td className="py-1 pr-2">{r.year}</td>
                      <td className="py-1 pr-2">{Math.round(r.gen).toLocaleString()}</td>
                      <td className="py-1 pr-2">{r.rate.toFixed(4)}</td>
                      <td className="py-1 pr-2">{Math.round(r.rev).toLocaleString()}</td>
                      <td className="py-1 pr-2">{Math.round(r.om).toLocaleString()}</td>
                      <td className="py-1 pr-2">{Math.round(r.net).toLocaleString()}</td>
                      <td className="py-1">{Math.round(r.cum).toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AnnotatedCard>
    </div>
  );
}
