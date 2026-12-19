"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import { CAPEX_DEFS, capexCalc, capexPresetRates } from "@/lib/capex";
import type { SystemType, ScaleTier } from "@/lib/capex";
import type { CapexConfigState } from "@/lib/store";
import { InfoTip } from "@/components/ui/info-tip";

const TYPE_LABELS: Record<SystemType, string> = { rooftop: "Rooftop", ground: "Solar farm", fpv: "Floating (FPV)" };
const SCALE_LABELS: Record<ScaleTier, string> = { small: "Small", medium: "Medium", large: "Large" };

export function CapexPanel({
  kwp,
  config,
  onChange,
  onApply,
}: {
  kwp: number;
  config: CapexConfigState;
  onChange: (partial: Partial<CapexConfigState>) => void;
  onApply: (mid: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const def = CAPEX_DEFS[config.type];
  const result = capexCalc(config.type, kwp, config.rates, config.fx);

  function selectTypeScale(type: SystemType, scale: ScaleTier) {
    onChange({ type, scale, rates: capexPresetRates(type, scale) });
  }

  return (
    <AnnotatedCard accent="blueprint">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center text-left justify-between font-mono text-xs tracking-wide text-ink-600 uppercase"
        >
          CAPEX estimate (optional · ±30% accuracy)
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        <InfoTip id="capex" />
      </div>

      {open && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-4">
            <div>
              <Label className="mb-1.5 text-xs" info="costSystemType">System type</Label>
              <div className="flex gap-1">
                {(Object.keys(TYPE_LABELS) as SystemType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => selectTypeScale(t, config.scale)}
                    className={cn(
                      "border px-2 py-1 text-xs",
                      config.type === t ? "border-blueprint-500 bg-blueprint-50 text-blueprint-700" : "border-paper-200 text-ink-600"
                    )}
                  >
                    {TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label className="mb-1.5 text-xs" info="costScale">Scale</Label>
              <div className="flex gap-1">
                {(Object.keys(SCALE_LABELS) as ScaleTier[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => selectTypeScale(config.type, s)}
                    className={cn(
                      "border px-2 py-1 text-xs",
                      config.scale === s ? "border-blueprint-500 bg-blueprint-50 text-blueprint-700" : "border-paper-200 text-ink-600"
                    )}
                  >
                    {SCALE_LABELS[s]}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{def.scaleLabels[["small", "medium", "large"].indexOf(config.scale)]}</p>
            </div>
            <div>
              <Label className="mb-1.5 text-xs" info="currencyMultiplier">Currency multiplier</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={config.fx}
                onChange={(e) => onChange({ fx: Number(e.target.value) })}
                className="h-7 w-24 px-1.5 text-xs"
              />
              <p className="mt-1 text-xs text-muted-foreground">× local currency vs. USD rates above</p>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            {kwp > 0 ? `${kwp.toFixed(2)} kWp DC` : "Run a calculation first to populate system size."}{" "}
            <InfoTip id="capexRates" />
          </p>

          <table className="w-full text-xs">
            <tbody>
              {result.lines.map((l) => (
                <tr key={l.id} className="border-b border-paper-100">
                  <td className="py-1.5 pr-2 text-ink-600">{l.label}</td>
                  <td className="py-1.5 pr-2">
                    <Input
                      type="number"
                      step="0.01"
                      value={config.rates[l.id] ?? 0}
                      onChange={(e) => onChange({ rates: { ...config.rates, [l.id]: Number(e.target.value) } })}
                      className="h-7 w-20 px-1.5 text-xs"
                    />
                    <span className="ml-1 text-muted-foreground">$/Wp</span>
                  </td>
                  <td className="py-1.5 text-right font-mono text-ink-900">${Math.round(l.cost).toLocaleString()}</td>
                </tr>
              ))}
              <tr className="border-b border-paper-100 font-medium">
                <td className="py-1.5" colSpan={2}>Hardware + labour subtotal</td>
                <td className="py-1.5 text-right font-mono">${Math.round(result.subtotal).toLocaleString()}</td>
              </tr>
              <tr className="border-b border-paper-100">
                <td className="py-1.5 pr-2 text-ink-600">
                  Engineering & commissioning
                  <Input
                    type="number"
                    step="0.5"
                    value={config.rates.epc_pct ?? 0}
                    onChange={(e) => onChange({ rates: { ...config.rates, epc_pct: Number(e.target.value) } })}
                    className="ml-2 h-6 inline-block w-14 px-1.5 text-xs"
                  />{" "}
                  %
                </td>
                <td />
                <td className="py-1.5 text-right font-mono">${Math.round(result.epcCost).toLocaleString()}</td>
              </tr>
              <tr className="border-b border-paper-100">
                <td className="py-1.5 pr-2 text-ink-600">
                  Contingency
                  <Input
                    type="number"
                    step="0.5"
                    value={config.rates.cont_pct ?? 0}
                    onChange={(e) => onChange({ rates: { ...config.rates, cont_pct: Number(e.target.value) } })}
                    className="ml-2 h-6 inline-block w-14 px-1.5 text-xs"
                  />{" "}
                  %
                </td>
                <td />
                <td className="py-1.5 text-right font-mono">${Math.round(result.contCost).toLocaleString()}</td>
              </tr>
              <tr className="font-semibold text-solar-700">
                <td className="py-1.5" colSpan={2}>Total estimate</td>
                <td className="py-1.5 text-right font-mono">${Math.round(result.total).toLocaleString()}</td>
              </tr>
            </tbody>
          </table>

          <div className="flex items-center justify-between border-t border-paper-200 pt-3 text-xs">
            <span className="text-muted-foreground">
              Range: ${Math.round(result.low).toLocaleString()} – ${Math.round(result.high).toLocaleString()}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => onApply(result.mid)}>
              Apply to financial cost
            </Button>
          </div>
        </div>
      )}
    </AnnotatedCard>
  );
}
