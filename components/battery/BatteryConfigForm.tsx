"use client";

import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import { BAT_CHEM } from "@/lib/battery";
import type { BatteryChemistryKey } from "@/lib/battery";
import type { BatteryConfigState } from "@/lib/store";

export function BatteryConfigForm({
  config,
  onChange,
  onRun,
  isRunning,
  hasGeneration,
  loadDailyKwh,
}: {
  config: BatteryConfigState;
  onChange: (partial: Partial<BatteryConfigState>) => void;
  onRun: () => void;
  isRunning: boolean;
  hasGeneration: boolean;
  loadDailyKwh: number;
}) {
  function selectChemistry(key: BatteryChemistryKey) {
    const chem = BAT_CHEM[key];
    onChange({ chemistry: key, dod: chem.dod, eta: chem.eta, cycles: chem.cycles });
  }

  return (
    <AnnotatedCard accent="solar" className="space-y-5">
      <AnnotationLabel>Battery configuration</AnnotationLabel>

      <div>
        <Label className="mb-2 text-xs" info="batteryChemistry">Chemistry</Label>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(BAT_CHEM) as BatteryChemistryKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => selectChemistry(key)}
              className={cn(
                "border px-2 py-1.5 text-left text-xs",
                config.chemistry === key
                  ? "border-solar-500 bg-solar-50 text-solar-700"
                  : "border-paper-200 text-ink-600 hover:border-solar-300"
              )}
            >
              {BAT_CHEM[key].label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">{BAT_CHEM[config.chemistry].note}</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label className="mb-1 text-xs" info="depthOfDischarge">Depth of discharge (%)</Label>
          <Input type="number" value={config.dod} onChange={(e) => onChange({ dod: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="roundTripEfficiency">Round-trip efficiency (%)</Label>
          <Input type="number" value={config.eta} onChange={(e) => onChange({ eta: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="cycleWarranty">Cycle warranty</Label>
          <Input type="number" value={config.cycles} onChange={(e) => onChange({ cycles: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="cRate">C-rate</Label>
          <Input
            type="number"
            step="0.1"
            value={config.crate}
            onChange={(e) => onChange({ crate: Number(e.target.value) })}
          />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="batteryCost">Cost ($/kWh)</Label>
          <Input type="number" value={config.cost} onChange={(e) => onChange({ cost: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="maxSweep">Max size to sweep (kWh)</Label>
          <Input type="number" value={config.capMax} onChange={(e) => onChange({ capMax: Number(e.target.value) })} />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="buyPrice">Buy price ($/kWh)</Label>
          <Input
            type="number"
            step="0.01"
            value={config.buyPrice}
            onChange={(e) => onChange({ buyPrice: Number(e.target.value) })}
          />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="batteryFeedIn">Feed-in tariff ($/kWh)</Label>
          <Input
            type="number"
            step="0.01"
            value={config.fitPrice}
            onChange={(e) => onChange({ fitPrice: Number(e.target.value) })}
          />
        </div>
      </div>

      <div>
        <Label className="mb-2 text-xs" info="batterySource">Generation source</Label>
        <div className="flex gap-1.5">
          {(["simple", "advanced"] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => onChange({ genSource: src })}
              className={cn(
                "flex-1 border px-2 py-1.5 text-xs capitalize",
                config.genSource === src
                  ? "border-blueprint-500 bg-blueprint-50 text-blueprint-700"
                  : "border-paper-200 text-ink-600"
              )}
            >
              {src}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-ink-600">
        {loadDailyKwh > 0 ? (
          <>✓ Load profile loaded — {loadDailyKwh.toFixed(1)} kWh/day.</>
        ) : (
          <>
            ✗ No load profile — build one on the{" "}
            <Link href="/load" className="text-blueprint-600 hover:underline">
              Load panel
            </Link>{" "}
            first.
          </>
        )}
      </p>

      <Button
        onClick={onRun}
        disabled={isRunning || !hasGeneration}
        className="w-full font-mono text-sm tracking-wide uppercase"
      >
        {isRunning ? "Running sweep…" : "Find optimal battery size"}
      </Button>
      {!hasGeneration && (
        <p className="text-xs text-negative">
          No generation data for the selected source yet — run a calculation there first.
        </p>
      )}
    </AnnotatedCard>
  );
}
