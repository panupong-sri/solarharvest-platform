"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import { OPEX_DEFS, opexCalc, opexPresetRates } from "@/lib/opex";
import type { SystemType, ScaleTier } from "@/lib/capex";
import type { OpexConfigState } from "@/lib/store";
import { InfoTip } from "@/components/ui/info-tip";

const SCALE_LABELS: Record<ScaleTier, string> = { small: "Small", medium: "Medium", large: "Large" };

export function OpexPanel({
  kwp,
  systemType,
  config,
  onChange,
  onApply,
}: {
  kwp: number;
  systemType: SystemType;
  config: OpexConfigState;
  onChange: (partial: Partial<OpexConfigState>) => void;
  onApply: (mid: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const def = OPEX_DEFS[systemType];
  const result = opexCalc(systemType, kwp, config.rates, config.fx);

  function selectScale(scale: ScaleTier) {
    onChange({ scale, rates: opexPresetRates(systemType, scale) });
  }

  return (
    <AnnotatedCard accent="solar">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center text-left justify-between font-mono text-xs tracking-wide text-ink-600 uppercase"
        >
          OPEX / O&amp;M estimate (optional · ±25% accuracy)
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        <InfoTip id="opex" />
      </div>

      {open && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-4">
            <div>
              <Label className="mb-1.5 text-xs" info="costScale">Scale</Label>
              <div className="flex gap-1">
                {(Object.keys(SCALE_LABELS) as ScaleTier[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => selectScale(s)}
                    className={cn(
                      "border px-2 py-1 text-xs",
                      config.scale === s ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600"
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
              <p className="mt-1 text-xs text-muted-foreground">× local currency vs. USD rates below</p>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            {kwp > 0 ? `${kwp.toFixed(2)} kWp DC · annual O&M costs below` : "Run a calculation first to populate system size."}{" "}
            <InfoTip id="opexRates" />
          </p>

          <table className="w-full text-xs">
            <tbody>
              {result.lines.map((l) => (
                <tr key={l.id} className="border-b border-paper-100">
                  <td className="py-1.5 pr-2 text-ink-600">
                    {l.label}
                    {l.fixed && <span className="ml-1 text-solar-500" title="Fixed-min: does not strictly scale with kWp">◆</span>}
                  </td>
                  <td className="py-1.5 pr-2">
                    <Input
                      type="number"
                      step="0.1"
                      value={config.rates[l.id] ?? 0}
                      onChange={(e) => onChange({ rates: { ...config.rates, [l.id]: Number(e.target.value) } })}
                      className="h-7 w-20 px-1.5 text-xs"
                    />
                    <span className="ml-1 text-muted-foreground">$/kWp/yr</span>
                  </td>
                  <td className="py-1.5 text-right font-mono text-ink-900">${Math.round(l.cost).toLocaleString()}</td>
                </tr>
              ))}
              <tr className="font-semibold text-solar-700">
                <td className="py-1.5" colSpan={2}>Total annual O&amp;M</td>
                <td className="py-1.5 text-right font-mono">${Math.round(result.total).toLocaleString()}</td>
              </tr>
            </tbody>
          </table>

          <div className="flex items-center justify-between border-t border-paper-200 pt-3 text-xs">
            <span className="text-muted-foreground">
              Range: ${Math.round(result.low).toLocaleString()} – ${Math.round(result.high).toLocaleString()}/yr
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => onApply(result.mid)}>
              Apply to financial O&amp;M
            </Button>
          </div>
        </div>
      )}
    </AnnotatedCard>
  );
}
