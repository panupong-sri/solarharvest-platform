"use client";

import { Choice, ConfigLink, NumberInput, type ConfigTarget } from "./controls";
import { PitchOptimizer } from "./PitchOptimizer";
import { effectiveMode, tableGeometry } from "@/lib/sitePlan";
import type { LayoutConfigState, Orientation } from "@/lib/store";

export function LayoutConfigForm({
  config,
  orient,
  latDeg,
  onChange,
  configTarget,
  siteDrawn = true,
}: {
  config: LayoutConfigState;
  orient: Orientation;
  latDeg: number;
  onChange: (partial: Partial<LayoutConfigState>) => void;
  configTarget: ConfigTarget;
  /** False in single point mode, where the yield leaves out row shading. */
  siteDrawn?: boolean;
}) {
  const flush = orient.rooftop && config.roofType === "pitched";
  const mode = effectiveMode(config.mode, config.roofType, orient);
  const table = tableGeometry(config, orient);
  const pitchRaised = table && !flush && config.pitchM < table.pitchM - 1e-6;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <NumberInput
          label="Module length (m)" info="moduleLength"
          step="0.001"
          value={config.modLenM}
          onChange={(v) => onChange({ modLenM: v })}
        />
        <NumberInput
          label="Module width (m)" info="moduleWidth"
          step="0.001"
          value={config.modWidM}
          onChange={(v) => onChange({ modWidM: v })}
        />
        <NumberInput label="Module power (Wp)" info="modulePower" value={config.modWp} onChange={(v) => onChange({ modWp: v })} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {orient.rooftop && (
          <Choice
            label="Roof type" info="roofType"
            value={config.roofType}
            onChange={(roofType) => onChange({ roofType })}
            options={[
              { key: "flat", label: "Flat" },
              { key: "pitched", label: "Pitched" },
            ]}
          />
        )}
        <Choice
          label="Module orientation" info="moduleOrientation"
          value={config.orientation}
          onChange={(orientation) => onChange({ orientation })}
          options={[
            { key: "portrait", label: "Portrait" },
            { key: "landscape", label: "Landscape" },
          ]}
        />
        {!flush && (
          <Choice
            label="Row arrangement" info="rowArrangement"
            value={mode}
            onChange={(m) => onChange({ mode: m })}
            options={[
              { key: "standard", label: "Standard rows" },
              { key: "ew", label: "E-W pairs", disabled: orient.tracking !== 0 },
            ]}
          />
        )}
      </div>

      {mode === "ew" && (
        <p className="border border-dashed border-paper-200 bg-paper-50 p-3 text-xs text-ink-600">
          E-W pairs affect the {siteDrawn ? "panel count" : "area"} only. The yield is still calculated for the single
          azimuth set in <ConfigLink target={configTarget} />, without shading between rows.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {!flush && (
          <div>
            <NumberInput
              label="Row pitch (m)" info="rowPitch"
              step="0.1"
              value={config.pitchM}
              onChange={(v) => onChange({ pitchM: v })}
            />
            {pitchRaised && (
              <p className="mt-1 text-xs text-muted-foreground">
                Rows would overlap, so {table.pitchM.toFixed(2)} m is used.
              </p>
            )}
          </div>
        )}
        {mode === "ew" && (
          <NumberInput
            label="Gap within a pair (m)" info="ewGap"
            step="0.05"
            value={config.ewGapM}
            onChange={(v) => onChange({ ewGapM: v })}
          />
        )}
        <NumberInput
          label="Edge setback (m)" info="edgeSetback"
          step="0.1"
          value={config.setbackM}
          onChange={(v) => onChange({ setbackM: v })}
        />
        <NumberInput
          label="Utilization (%)" info="utilization"
          max={100}
          value={config.utilizationPct}
          onChange={(v) => onChange({ utilizationPct: Math.min(100, v) })}
        />
      </div>

      {!flush && (
        <PitchOptimizer config={config} orient={orient} latDeg={latDeg} onChange={onChange} siteDrawn={siteDrawn} />
      )}
    </div>
  );
}
