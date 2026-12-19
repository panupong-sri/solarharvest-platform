"use client";

import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAdvisorRecommendation } from "@/lib/advisor";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

/** Project Setup + Advisor, ported from pv-calculator.html's #project-setup-card
 * (Target System Size input -> IEC/NREL tier lookup -> "Apply filters" button
 * that seeds the module/inverter search boxes and the String Designer's
 * target DC/AC ratio). */
export function ProjectSetupCard({
  targetKwp,
  onTargetKwpChange,
  onApplyFilters,
}: {
  targetKwp: number;
  onTargetKwpChange: (kwp: number) => void;
  onApplyFilters: () => void;
}) {
  const rec = getAdvisorRecommendation(targetKwp);

  return (
    <AnnotatedCard accent="blueprint" className="space-y-4">
      <AnnotationLabel info="projectSetup">Project setup</AnnotationLabel>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-52">
          <Label className="mb-1 text-xs" info="targetSize">Target System Size (kWp)</Label>
          <Input
            type="number"
            placeholder="e.g. 1000"
            min={0.1}
            step={0.5}
            value={targetKwp || ""}
            onChange={(e) => onTargetKwpChange(Number(e.target.value))}
          />
        </div>
        {rec && (
          <span className="mb-0.5 border border-paper-200 bg-paper-50 px-2.5 py-1.5 font-mono text-[11px] tracking-wide text-ink-600 uppercase">
            {rec.tier.label}
          </span>
        )}
      </div>

      {rec && (
        <div className="space-y-3 border border-paper-200 bg-paper-50 p-3.5">
          <p className="font-mono text-[11px] tracking-wide text-ink-500 uppercase">
            IEC / NREL guideline · <span className="text-ink-900 normal-case">{rec.tier.label}</span>
          </p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
            <RecStat label="System voltage" info="systemVoltage" value={`${rec.tier.voltage} V DC`} />
            <RecStat label="Module Wp class" info="moduleClass" value={`${rec.tier.modWpMin}–${rec.tier.modWpMax} Wp`} />
            <RecStat label="Max module Isc" info="maxModuleIsc" value={`≤ ${rec.tier.modIscMax} A`} />
            <RecStat label="Inverter size" info="inverterSize" value={`${rec.tier.invKwMin}–${rec.tier.invKwMax} kW`} />
            <RecStat label="Inverter count" info="inverterCountGuide" value={`≈ ${rec.invCount} unit${rec.invCount !== 1 ? "s" : ""}`} />
            <RecStat label="Inverter MPPT top" info="mpptTop" value={`≥ ${rec.mpptHighMin} V`} />
            <RecStat label="Modules / string" info="modulesPerString" value={`${rec.tier.mpsTypMin}–${rec.tier.mpsTypMax}`} />
            <RecStat label="Target DC/AC" info="dcAcRatio" value={`${rec.tier.dcacMin.toFixed(2)}–${rec.tier.dcacMax.toFixed(2)}×`} />
          </div>
          <p className="text-xs leading-relaxed text-ink-600">{rec.tier.note}</p>
          <Button type="button" variant="solar" size="sm" className="max-sm:h-auto max-sm:max-w-full max-sm:py-2 max-sm:whitespace-normal" onClick={onApplyFilters}>
            Apply filters to module &amp; inverter search ↓
          </Button>
        </div>
      )}
    </AnnotatedCard>
  );
}

function RecStat({ label, info, value }: { label: string; info: DefinitionId; value: string }) {
  return (
    <div>
      <div className="mb-0.5 text-[11px] text-muted-foreground">
        {label} <InfoTip id={info} />
      </div>
      <div className="font-medium text-ink-900">{value}</div>
    </div>
  );
}
