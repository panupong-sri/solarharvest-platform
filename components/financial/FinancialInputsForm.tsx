"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import type { FinancialConfigState, FinSource } from "@/lib/store";

const SOURCE_LABELS: Record<FinSource, string> = {
  "simple-p50": "Simple Cal · P50",
  "simple-p90": "Simple Cal · P90",
  advanced: "Advanced Cal",
};

export function FinancialInputsForm({
  config,
  onChange,
  onCalculate,
  hasLoadProfile,
}: {
  config: FinancialConfigState;
  onChange: (partial: Partial<FinancialConfigState>) => void;
  onCalculate: () => void;
  hasLoadProfile: boolean;
}) {
  return (
    <AnnotatedCard accent="blueprint" className="space-y-5">
      <AnnotationLabel info="projectInputs">Project inputs</AnnotationLabel>

      <div>
        <Label className="mb-2 text-xs" info="financialSource">Generation source</Label>
        <div className="flex gap-1">
          {(Object.keys(SOURCE_LABELS) as FinSource[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange({ source: s })}
              className={cn(
                "flex-1 border px-2 py-1.5 text-xs",
                config.source === s ? "border-blueprint-500 bg-blueprint-50 text-blueprint-700" : "border-paper-200 text-ink-600"
              )}
            >
              {SOURCE_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label className="mb-1 text-xs" info="systemCost">System cost ($)</Label>
          <Input type="number" value={config.cost} onChange={(e) => onChange({ cost: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="subsidy">Subsidy ($)</Label>
          <Input type="number" value={config.subsidy} onChange={(e) => onChange({ subsidy: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="electricityTariff">Electricity tariff ($/kWh)</Label>
          <Input type="number" step="0.01" value={config.tariff} onChange={(e) => onChange({ tariff: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="tariffEscalation">Tariff escalation (%/yr)</Label>
          <Input type="number" step="0.1" value={config.escalationPct} onChange={(e) => onChange({ escalationPct: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="degradation">Panel degradation (%/yr)</Label>
          <Input type="number" step="0.1" value={config.degradationPct} onChange={(e) => onChange({ degradationPct: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="discountRate">Discount rate (%)</Label>
          <Input type="number" step="0.5" value={config.discountPct} onChange={(e) => onChange({ discountPct: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="omCost">O&amp;M ($/kWp/yr)</Label>
          <Input type="number" step="0.5" value={config.om} onChange={(e) => onChange({ om: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="lifetime">Project lifetime (yr)</Label>
          <Input type="number" value={config.lifeYears} onChange={(e) => onChange({ lifeYears: Number(e.target.value) })} />
        </div>
      </div>

      <div className="space-y-3 border-t border-paper-200 pt-4">
        <div className="flex items-center justify-between">
          <Label className="font-normal" info="modelSelfConsumption">Model self-consumption</Label>
          <Switch
            checked={config.useSelfConsumption}
            onCheckedChange={(v) => onChange({ useSelfConsumption: v })}
            disabled={!hasLoadProfile}
          />
        </div>
        {config.useSelfConsumption && (
          <div>
            <Label className="mb-1 text-xs" info="financialFeedIn">Feed-in tariff ($/kWh)</Label>
            <Input type="number" step="0.01" value={config.fitPrice} onChange={(e) => onChange({ fitPrice: Number(e.target.value) })} />
          </div>
        )}
        {!hasLoadProfile && (
          <p className="text-xs text-muted-foreground">Build a load profile on the Load panel to enable this.</p>
        )}
      </div>

      <Button onClick={onCalculate} className="w-full font-mono text-sm tracking-wide uppercase">
        Calculate
      </Button>
    </AnnotatedCard>
  );
}
