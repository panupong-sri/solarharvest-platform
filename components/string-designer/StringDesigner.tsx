"use client";

import { useEffect, useMemo } from "react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  vocCold,
  vmpHot,
  HOT_CELL_C,
  mpsBounds,
  defaultMps,
  voltageCheck,
  stringCount,
  autoInverterSizing,
  dcAcCheck,
  idcmaxCheck,
  wasIdcmaxBinding,
} from "@/lib/stringDesign";
import type { EquipmentKind, ModuleSpecs, InverterSpecs } from "@/lib/types";
import type { DesignerState } from "@/lib/store";
import { SystemHierarchy } from "./SystemHierarchy";
import { InfoTip } from "@/components/ui/info-tip";

const STATUS_CLASS = {
  undersized: "text-negative",
  good: "text-positive",
  "moderate-clipping": "text-solar-600",
  "heavy-clipping": "text-negative",
} as const;

/** Faithful port of pv-calculator.html's #string-designer-card (~2021-2102):
 * same section order, labels and helper copy as the reference tool, just
 * re-skinned for the light "blueprint" theme instead of its dark one. */
export function StringDesigner({
  module,
  inverter,
  designer,
  onChange,
  onFind,
}: {
  module: ModuleSpecs;
  inverter: InverterSpecs;
  designer: DesignerState;
  onChange: (partial: Partial<DesignerState>) => void;
  /** Shows recommended components of this kind. */
  onFind?: (kind: EquipmentKind) => void;
}) {
  // CEC entries carry no datasheet limits, only the MPPT window and rated current.
  const isCec = !inverter._custom;
  const limitLabel = isCec ? "MPPT upper limit" : "Vdcmax";
  const hasMppt = !!(inverter.Mppt_low_V && inverter.Mppt_high_V);
  const vocC = vocCold(module.Voc_V, module.beta_oc, designer.tMinC);
  const bounds = mpsBounds(vocC, inverter.Vdcmax_V, module.Vmp_V, inverter.Mppt_low_V, inverter.Mppt_high_V);

  // Auto-pick a sensible MPS the first time this module/inverter pair is designed,
  // or if the current choice is no longer voltage-safe.
  useEffect(() => {
    if (designer.mps === null || designer.mps > bounds.mpsMaxVoc) {
      onChange({ mps: defaultMps(bounds, hasMppt) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [module.name, inverter.name, designer.tMinC]);

  const mps = designer.mps ?? defaultMps(bounds, hasMppt);
  const check = useMemo(
    () => voltageCheck(mps, module.Vmp_V, vocC, inverter.Vdcmax_V, inverter.Mppt_low_V, inverter.Mppt_high_V, limitLabel),
    [mps, module.Vmp_V, vocC, inverter.Vdcmax_V, inverter.Mppt_low_V, inverter.Mppt_high_V, limitLabel]
  );

  const { totalStrings, actualKwp } = useMemo(
    () => stringCount(designer.targetKwp, mps, module.Pmax_W),
    [designer.targetKwp, mps, module.Pmax_W]
  );

  const sizing = useMemo(
    () =>
      autoInverterSizing(
        inverter.Paco_W,
        designer.targetDcAc,
        mps,
        module.Pmax_W,
        totalStrings,
        inverter.Idcmax_A,
        module.Isc_A
      ),
    [inverter.Paco_W, designer.targetDcAc, mps, module.Pmax_W, totalStrings, inverter.Idcmax_A, module.Isc_A]
  );

  const strPerInv = designer.strPerInv ?? sizing.strPerInv;
  const autoNInv = designer.strPerInv ? Math.ceil(totalStrings / designer.strPerInv) : sizing.nInv;
  const nInv = designer.nInverters ?? autoNInv;

  const ratio = dcAcCheck(mps, strPerInv, module.Pmax_W, inverter.Paco_W);
  const idcmax = idcmaxCheck(strPerInv, module.Isc_A, inverter.Idcmax_A);
  const binding = wasIdcmaxBinding(
    inverter.Paco_W,
    designer.targetDcAc,
    mps,
    module.Pmax_W,
    inverter.Idcmax_A,
    module.Isc_A
  );
  const maxByIsc =
    inverter.Idcmax_A && module.Isc_A > 0 ? Math.floor(inverter.Idcmax_A / module.Isc_A) : null;

  const hotV = mps * vmpHot(module.Vmp_V, module.beta_oc);
  const hotOk = !hasMppt || hotV >= inverter.Mppt_low_V;
  const installedStrings = strPerInv * nInv;

  // Offer alternatives when the ratio is outside the typical range (unless the
  // user asked for that ratio) or the string leaves the MPPT window.
  const shownRatio = Number(ratio.ratio.toFixed(2));
  const ratioOff =
    shownRatio < Math.min(1.1, designer.targetDcAc) || shownRatio > Math.max(1.3, designer.targetDcAc);
  const suggestOthers = ratioOff || binding.binding || check.vmpLine.ok === false || !hotOk;

  const maxShow = Math.min(30, Math.max(bounds.mpsMaxVoc + 2, bounds.mpsMaxMppt + 2, 5));

  return (
    <AnnotatedCard accent="blueprint" className="space-y-5">
      <AnnotationLabel info="stringDesigner">String designer</AnnotationLabel>

      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <div className="mb-1 font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
            Module <InfoTip id="pvModule" />
          </div>
          <p className="leading-relaxed text-ink-600">
            Vmp <strong className="text-ink-900">{module.Vmp_V} V</strong> · Voc{" "}
            <strong className="text-ink-900">{module.Voc_V} V</strong> · Voc({designer.tMinC}°C){" "}
            <strong className="text-ink-900">{vocC.toFixed(1)} V</strong> · {module.Pmax_W} Wp
          </p>
        </div>
        <div>
          <div className="mb-1 font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
            Inverter <InfoTip id="inverter" />
          </div>
          <p className="leading-relaxed text-ink-600">
            {hasMppt ? (
              <>
                MPPT <strong className="text-ink-900">{inverter.Mppt_low_V}–{inverter.Mppt_high_V} V</strong> ·{" "}
              </>
            ) : null}
            {!isCec && (
              <>
                Vdcmax <strong className="text-ink-900">{inverter.Vdcmax_V} V</strong> ·{" "}
              </>
            )}
            Pac {inverter.Paco_W} W
            {!hasMppt && (
              <span className="ml-1 text-xs text-muted-foreground">(PVWatts — MPPT range not specified)</span>
            )}
          </p>
        </div>
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Label className="text-xs" info="modulesPerString">Modules per string</Label>
          <span>·</span>
          <span className="flex items-center gap-1.5">
            Design min temp
            <Input
              type="number"
              min={-40}
              max={30}
              step={5}
              value={designer.tMinC}
              onChange={(e) => onChange({ tMinC: Number(e.target.value) })}
              className="h-6 w-16 px-1.5 text-xs"
            />
            °C <InfoTip id="designMinTemp" />
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: maxShow }, (_, i) => i + 1).map((m) => {
            const vocSafe = m <= bounds.mpsMaxVoc;
            const inMppt = hasMppt ? m >= bounds.mpsMinMppt && m <= bounds.mpsMaxMppt : vocSafe;
            const selected = mps === m;
            return (
              <button
                key={m}
                type="button"
                disabled={!vocSafe}
                onClick={() => onChange({ mps: m, strPerInv: null, nInverters: null })}
                className={cn(
                  "h-8 w-8 border-2 font-mono text-xs",
                  !vocSafe && "cursor-not-allowed border-negative/25 bg-negative/10 text-negative/70 line-through",
                  vocSafe &&
                    !inMppt &&
                    !selected &&
                    "border-solar-300/60 bg-solar-50 text-solar-600",
                  vocSafe && inMppt && !selected && "border-positive/40 bg-positive/10 text-positive",
                  vocSafe && !inMppt && selected && "border-solar-500 bg-solar-500 text-white",
                  vocSafe && inMppt && selected && "border-positive bg-positive text-white"
                )}
              >
                {m}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-positive" />
            Valid (MPPT range)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-solar-500" />
            Outside MPPT range (Voc still safe)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-negative" />
            Cold Voc too high
          </span>
        </div>
      </div>

      <div className="space-y-1 border-t border-paper-200 pt-3 text-sm">
        <p className="font-medium">
          Voltage checks <InfoTip id="voltageChecks" />
        </p>
        <VoltLine label={`String Vmp (${mps}×${module.Vmp_V} V = ${check.vstr.toFixed(1)} V)`} line={check.vmpLine} />
        {hasMppt && (
          <VoltLine
            label={`String Vmp hot (${HOT_CELL_C}°C cell, ≈ ${hotV.toFixed(1)} V)`}
            line={{
              ok: hotOk,
              message: hotOk
                ? `above MPPT minimum ${inverter.Mppt_low_V} V`
                : `below MPPT minimum ${inverter.Mppt_low_V} V, so expect lost output on hot days`,
            }}
          />
        )}
        <VoltLine
          label={`String Voc cold (${mps}×${vocC.toFixed(1)} V = ${check.vstrOc.toFixed(1)} V)`}
          line={check.vocLine}
        />
        {isCec && (
          <p className="text-xs text-ink-500">
            The CEC library has no maximum input voltage, so cold Voc is held below the MPPT upper limit. Strings can
            come out shorter than the Project Setup guideline. If the datasheet allows a higher voltage, enter the
            inverter under Custom specs.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-4 border-t border-paper-200 pt-3 text-sm">
        <p className="text-ink-600">
          Target: <strong className="text-ink-900">{designer.targetKwp.toLocaleString()}</strong> kWp{" "}
          <span className="text-xs text-muted-foreground">— set in Project Setup above</span> <InfoTip id="targetSize" />
        </p>
        <p className="text-ink-600">
          → <strong className="text-ink-900">{totalStrings}</strong> total string{totalStrings !== 1 ? "s" : ""} ·{" "}
          <strong className="text-ink-900">{actualKwp.toFixed(1)} kWp</strong> DC <InfoTip id="totalStrings" />
        </p>
      </div>

      <div className="space-y-4 border border-paper-200 bg-paper-50 p-4">
        <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">Inverter sizing</div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Label className="text-xs" info="dcAcRatio">Target DC/AC Ratio</Label>
            <span className="text-xs text-muted-foreground">(typical 1.10–1.30)</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Input
              type="number"
              step="0.05"
              min="0.8"
              max="2"
              value={designer.targetDcAc}
              onChange={(e) => onChange({ targetDcAc: Number(e.target.value), strPerInv: null, nInverters: null })}
              className="w-24"
            />
            <span
              className={cn(
                "border px-2 py-1 font-mono text-xs",
                binding.binding ? "border-solar-500 text-solar-700" : STATUS_CLASS[ratio.status]
              )}
            >
              actual {ratio.ratio.toFixed(2)}×{binding.binding ? " (Idcmax limited)" : ""}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-500">
            Sets how many strings auto-fit per inverter. Increase for more oversizing (more clipping); decrease to
            avoid clipping.
          </p>

          {binding.binding && (
            <p className="mt-2 text-xs text-solar-700">
              ⚠ Target {designer.targetDcAc.toFixed(2)}× not achievable — inverter Idcmax ({inverter.Idcmax_A} A) caps
              strings at {maxByIsc}. Max DC/AC with this combination:{" "}
              <strong>{binding.maxAchievableRatio?.toFixed(2)}×</strong>.
            </p>
          )}
          {onFind && suggestOthers && (
            <div className="mt-2 space-y-2 text-xs">
              <p className="text-ink-500">Find a component that suits this design better:</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="solar" onClick={() => onFind("inverter")}>
                  ↑ Find compatible inverter
                </Button>
                <Button type="button" size="sm" variant="solar" onClick={() => onFind("module")}>
                  ↑ Find compatible module
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label className="mb-1 text-xs" info="stringsPerInverter">Strings per Inverter</Label>
            <Input
              type="number"
              value={strPerInv}
              onChange={(e) => onChange({ strPerInv: Number(e.target.value), nInverters: null })}
            />
            <p className="mt-1 text-xs text-ink-500">All strings share one MPPT block</p>
          </div>
          <div>
            <Label className="mb-1 text-xs" info="numberOfInverters">Number of Inverters</Label>
            <Input
              type="number"
              value={nInv}
              onChange={(e) => onChange({ nInverters: Number(e.target.value) })}
            />
            <p className="mt-1 text-xs text-ink-500">= ceil(total strings ÷ strings/inv)</p>
          </div>
        </div>

        <div className="space-y-1 text-sm">
          <p>
            DC/AC: <span className={STATUS_CLASS[ratio.status]}>{ratio.message}</span>
          </p>
          {idcmax && (
            <p>
              Total DC input current <InfoTip id="dcInputCurrent" />:{" "}
              <span className={idcmax.ok ? "text-positive" : "text-negative"}>
                {idcmax.ok ? "✓" : "✗"} {idcmax.totalIsc.toFixed(1)} A / {inverter.Idcmax_A} A (Idcmax)
              </span>
              <span className="ml-1 text-xs text-muted-foreground">(total inverter input, not per MPPT channel)</span>
            </p>
          )}
          {isCec && (
            <p>
              Total string Isc <InfoTip id="dcInputCurrent" />: {(strPerInv * module.Isc_A).toFixed(1)} A
              {inverter.Idc_rated_A != null && ` · inverter rated DC current ${inverter.Idc_rated_A} A`}
              <span className="ml-1 text-xs text-muted-foreground">
                (rated, not a limit — check the datasheet&apos;s maximum input current)
              </span>
            </p>
          )}
          <p className="font-semibold text-ink-900">
            Total: {((mps * strPerInv * nInv * module.Pmax_W) / 1000).toFixed(1)} kWp DC ·{" "}
            {nInv} × {(inverter.Paco_W / 1000).toFixed(1)} kW = {((nInv * inverter.Paco_W) / 1000).toFixed(1)} kW AC ·{" "}
            {nInv} inverter{nInv !== 1 ? "s" : ""} × {strPerInv} string{strPerInv !== 1 ? "s" : ""}
          </p>
          {installedStrings !== totalStrings && (
            <p className="text-xs text-ink-500">
              {installedStrings} strings installed, {totalStrings} needed for the target: every inverter gets the same
              number of strings.
            </p>
          )}
        </div>
      </div>

      <SystemHierarchy
        module={module}
        inverter={inverter}
        mps={mps}
        strPerInv={strPerInv}
        nInv={nInv}
        vocColdV={vocC}
        tMinC={designer.tMinC}
        vmpOk={check.vmpLine.ok}
        vocOk={check.vocLine.ok}
        acVolts={designer.acVolts}
        acPhases={designer.acPhases}
        onAcChange={onChange}
      />

      <Button
        type="button"
        variant="solar"
        size="sm"
        onClick={() => {
          onChange({ mps, strPerInv, nInverters: nInv });
          document.getElementById("advanced-system-configuration")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      >
        Apply to Configuration ↓
      </Button>
    </AnnotatedCard>
  );
}

function VoltLine({ label, line }: { label: string; line: { ok: boolean | null; message: string } }) {
  return (
    <p>
      {label}:{" "}
      <span className={line.ok === null ? "text-muted-foreground" : line.ok ? "text-positive" : "text-negative"}>
        {line.ok === null ? "" : line.ok ? "✓ " : "✗ "}
        {line.message}
      </span>
    </p>
  );
}
