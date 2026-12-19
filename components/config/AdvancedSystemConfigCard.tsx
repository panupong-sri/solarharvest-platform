"use client";

import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { AdvConfigState, DesignerState } from "@/lib/store";

/** String layout and terrain shading for the pvlib ModelChain run. Mounting
 * and orientation are in MountingCard. The run button lives on the page. */
export function AdvancedSystemConfigCard({
  designer,
  onDesignerChange,
  advConfig,
  onAdvConfigChange,
}: {
  designer: DesignerState;
  onDesignerChange: (partial: Partial<DesignerState>) => void;
  advConfig: AdvConfigState;
  onAdvConfigChange: (partial: Partial<AdvConfigState>) => void;
}) {
  const { usehorizon } = advConfig;

  return (
    <AnnotatedCard id="advanced-system-configuration" accent="solar" className="space-y-5 scroll-mt-20">
      <AnnotationLabel info="stringConfiguration">String configuration</AnnotationLabel>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <Label className="mb-1 text-xs" info="modulesPerString">Modules per String</Label>
          <Input
            type="number"
            min={1}
            placeholder="Auto"
            value={designer.mps ?? ""}
            onChange={(e) => onDesignerChange({ mps: Number(e.target.value) })}
          />
          {designer.module && designer.mps && (
            <p className="mt-1 text-xs text-ink-500">
              String: {(designer.mps * designer.module.Vmp_V).toFixed(0)} V (Vmp) /{" "}
              {(designer.mps * designer.module.Voc_V).toFixed(0)} V (Voc)
            </p>
          )}
        </div>
        <div>
          <Label className="mb-1 text-xs" info="stringsPerInverter">Strings per Inverter</Label>
          <Input
            type="number"
            min={1}
            placeholder="Auto"
            value={designer.strPerInv ?? ""}
            onChange={(e) => onDesignerChange({ strPerInv: Number(e.target.value) })}
          />
        </div>
        <div>
          <Label className="mb-1 text-xs" info="numberOfInverters">Number of Inverters</Label>
          <Input
            type="number"
            min={1}
            placeholder="Auto"
            value={designer.nInverters ?? ""}
            onChange={(e) => onDesignerChange({ nInverters: Number(e.target.value) })}
          />
          {designer.inverter && designer.nInverters && (
            <p className="mt-1 text-xs text-ink-500">
              Total AC: {((designer.nInverters * designer.inverter.Paco_W) / 1000).toFixed(1)} kW
            </p>
          )}
        </div>
      </div>

      <div className="space-y-2 border-t border-paper-200 pt-4">
        <Label className="text-xs" info="terrainHorizon">Terrain Horizon Shading</Label>
        <div className="flex gap-1.5">
          {[
            { v: true, label: "On (PVGIS)" },
            { v: false, label: "Off" },
          ].map((opt) => (
            <button
              key={String(opt.v)}
              type="button"
              onClick={() => onAdvConfigChange({ usehorizon: opt.v })}
              className={cn(
                "flex-1 border px-2 py-1.5 text-xs",
                usehorizon === opt.v ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-400">
          Uses PVGIS terrain horizon profile — reduces irradiance when sun is blocked by hills or mountains
        </p>
      </div>
    </AnnotatedCard>
  );
}
