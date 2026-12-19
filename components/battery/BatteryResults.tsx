"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { BatteryOptimizationChart } from "./BatteryOptimizationChart";
import { BatteryMonthlyChart } from "./BatteryMonthlyChart";
import { BAT_CHEM } from "@/lib/battery";
import type { BatteryOptimizerResult } from "@/lib/battery";
import type { BatteryChemistryKey } from "@/lib/battery";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

export function BatteryResults({
  result,
  chemistry,
  buyPrice,
}: {
  result: BatteryOptimizerResult;
  chemistry: BatteryChemistryKey;
  buyPrice: number;
}) {
  const [showTable, setShowTable] = useState(false);
  const { sweep, kneeIdx, baseline, totalLoad } = result;
  const rec = sweep[kneeIdx];
  const baseSS = totalLoad > 0 ? (1 - baseline.annImport / totalLoad) * 100 : 0;
  const isZero = rec.cap === 0;
  const ssGain = (rec.selfSufficiency - baseSS).toFixed(1);
  const pbText = isZero ? "—" : rec.payback >= 99 ? ">99 yr" : `${rec.payback.toFixed(1)} yr`;
  const savText = isZero ? "—" : `$${Math.round(rec.saving).toLocaleString()}/yr`;
  const lcosText = rec.lcos > 0 ? `$${rec.lcos.toFixed(3)}/kWh` : "—";

  const metrics: { label: string; info: DefinitionId; value: string; note: string }[] = [
    { label: "Self-sufficiency", info: "selfSufficiency", value: `${rec.selfSufficiency.toFixed(1)}%`, note: `baseline ${baseSS.toFixed(1)}% · +${ssGain}% gain` },
    { label: "Self-consumption", info: "batterySelfConsumption", value: `${rec.selfConsumption.toFixed(1)}%`, note: "direct use + battery storage" },
    { label: "Simple payback", info: "batteryPayback", value: pbText, note: savText },
    { label: "LCOS", info: "lcos", value: lcosText, note: "levelized cost of storage" },
  ];

  return (
    <div className="space-y-6">
      <AnnotatedCard accent={isZero ? "blueprint" : "solar"} dashed={isZero}>
        <AnnotationLabel className="mb-2 block" info="batteryRecommendation">Recommendation</AnnotationLabel>
        {isZero ? (
          <p className="max-w-xl text-sm text-ink-600">
            No battery appears cost-effective at ${buyPrice}/kWh. Adding any battery gives less than
            1% additional self-sufficiency per kWh — the marginal return is below the threshold.
            Consider a higher electricity rate or larger solar system.
          </p>
        ) : (
          <div className="flex flex-wrap items-start gap-8">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-3xl font-semibold text-ink-900">{rec.cap.toFixed(1)}</span>
                <span className="text-ink-600">kWh</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {BAT_CHEM[chemistry].label} · {rec.usable.toFixed(1)} kWh usable
              </p>
            </div>
            <div className="max-w-sm">
              <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">Rationale</div>
              <p className="mt-1 text-sm text-ink-600">
                Knee of curve — adding more than <strong>{rec.cap.toFixed(1)} kWh</strong> yields less than
                1 percentage point of additional self-sufficiency per kWh installed.
              </p>
            </div>
          </div>
        )}
      </AnnotatedCard>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className="border border-paper-200 bg-card p-4">
            <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
              {m.label} <InfoTip id={m.info} />
            </div>
            <div className="mt-1 font-mono text-xl font-semibold text-ink-900">{m.value}</div>
            <div className="mt-1 text-xs text-muted-foreground">{m.note}</div>
          </div>
        ))}
      </div>

      <BatteryOptimizationChart sweep={sweep} kneeIdx={kneeIdx} />
      <BatteryMonthlyChart baselineImport={baseline.mImport} recImport={rec.mImport} recCap={rec.cap} />

      <AnnotatedCard accent="blueprint">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="flex flex-1 items-center text-left justify-between font-mono text-xs tracking-wide text-ink-600 uppercase"
          >
            Full sweep table ({sweep.length} sizes)
            {showTable ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          <InfoTip id="sweepTable" />
        </div>
        {showTable && (
          <div className="mt-3 max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b border-paper-200 text-left text-muted-foreground">
                  <th className="py-1.5 pr-2">Cap (kWh)</th>
                  <th className="py-1.5 pr-2">Usable</th>
                  <th className="py-1.5 pr-2">Self-suff.</th>
                  <th className="py-1.5 pr-2">Self-cons.</th>
                  <th className="py-1.5 pr-2">Import</th>
                  <th className="py-1.5 pr-2">Export</th>
                  <th className="py-1.5 pr-2">Saving</th>
                  <th className="py-1.5">Payback</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {sweep.map((s, i) => (
                  <tr
                    key={s.cap}
                    className={i === kneeIdx ? "bg-solar-50 font-semibold text-solar-700" : "border-b border-paper-100"}
                  >
                    <td className="py-1 pr-2">{s.cap.toFixed(1)}{i === kneeIdx ? " ★" : ""}</td>
                    <td className="py-1 pr-2">{s.usable.toFixed(1)}</td>
                    <td className="py-1 pr-2">{s.selfSufficiency.toFixed(1)}%</td>
                    <td className="py-1 pr-2">{s.selfConsumption.toFixed(1)}%</td>
                    <td className="py-1 pr-2">{Math.round(s.annImport).toLocaleString()}</td>
                    <td className="py-1 pr-2">{Math.round(s.annExport).toLocaleString()}</td>
                    <td className="py-1 pr-2">${Math.round(s.saving).toLocaleString()}</td>
                    <td className="py-1">{s.cap === 0 ? "—" : s.payback >= 99 ? ">99" : s.payback.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AnnotatedCard>
    </div>
  );
}
