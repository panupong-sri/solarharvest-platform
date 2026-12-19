"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { fitModule, fitInverter, ApiClientError } from "@/lib/apiClient";
import {
  listCustomEquipment,
  saveCustomEquipment,
  deleteCustomEquipmentByName,
  StorageError,
} from "@/lib/localProfiles";
import {
  buildFittedModule,
  buildFittedInverter,
  moduleSpecsFromRaw,
  inverterSpecsFromRaw,
} from "@/lib/customEquipment";
import type { EquipmentKind, ModuleSpecs, InverterSpecs } from "@/lib/types";
import type { DefinitionId } from "@/lib/definitions";

type Specs = ModuleSpecs | InverterSpecs;

const CELL_TECHS = [
  { value: "monoSi", label: "Mono c-Si" },
  { value: "multiSi", label: "Multi c-Si" },
  { value: "polySi", label: "Poly c-Si" },
  { value: "cis", label: "CIS" },
  { value: "cigs", label: "CIGS" },
  { value: "cdte", label: "CdTe" },
  { value: "amorphous", label: "Amorphous" },
] as const;

const MODULE_FIELDS: { key: string; info: DefinitionId; label: string; placeholder: string; step: string; hint?: string }[] = [
  { key: "vmp", info: "vmp", label: "Vmp (V)", placeholder: "40.0", step: "0.1" },
  { key: "imp", info: "imp", label: "Imp (A)", placeholder: "10.0", step: "0.1" },
  { key: "voc", info: "voc", label: "Voc (V)", placeholder: "49.0", step: "0.1" },
  { key: "isc", info: "isc", label: "Isc (A)", placeholder: "10.5", step: "0.1" },
  { key: "gamma", info: "tempCoeffPmax", label: "γ_Pmax (%/°C)", placeholder: "-0.36", step: "0.01", hint: "Negative, e.g. -0.35 for mono-Si" },
  { key: "betavoc", info: "tempCoeffVoc", label: "β_Voc (V/°C)", placeholder: "-0.135", step: "0.001", hint: "e.g. -0.13 for a 50 V Voc panel" },
  { key: "alphaisc", info: "tempCoeffIsc", label: "α_Isc (A/°C)", placeholder: "0.004", step: "0.001", hint: "e.g. 0.004 for a 10 A Isc panel" },
  { key: "cells", info: "cellsInSeries", label: "Cells in series", placeholder: "60", step: "1" },
  { key: "area", info: "moduleArea", label: "Module area (m²)", placeholder: "1.7", step: "0.01" },
];

/** Custom equipment: fit-from-datasheet form + saved-library list, ported
 * from pv-calculator.html's mod-custom-section/inv-custom-section
 * (~1874-2000, fitCustomModule/fitCustomInverter ~7150-7214). */
export function CustomEquipmentPanel({
  kind,
  selected,
  onSelect,
}: {
  kind: EquipmentKind;
  selected: Specs | null;
  onSelect: (specs: Specs) => void;
}) {
  const [saved, setSaved] = useState<Record<string, Record<string, unknown>>>({});
  const [name, setName] = useState("");
  const [celltype, setCelltype] = useState<(typeof CELL_TECHS)[number]["value"]>("monoSi");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [pac, setPac] = useState("");
  const [eta, setEta] = useState("");
  const [vdcmax, setVdcmax] = useState("600");
  const [idcmax, setIdcmax] = useState("");
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [fitting, setFitting] = useState(false);

  function reload() {
    listCustomEquipment()
      .then((res) => setSaved(kind === "module" ? res.modules : res.inverters))
      .catch(() => setSaved({}));
  }
  useEffect(reload, [kind]);

  async function handleFit() {
    if (!name.trim()) {
      setStatus({ kind: "error", text: "Enter a name." });
      return;
    }
    setFitting(true);
    setStatus({ kind: "ok", text: kind === "module" ? "Fitting CEC parameters via pvlib…" : "Building inverter model…" });
    try {
      let specs: Specs;
      let rawParams: Record<string, unknown>;
      if (kind === "module") {
        const nums = {
          v_mp: parseFloat(fields.vmp),
          i_mp: parseFloat(fields.imp),
          v_oc: parseFloat(fields.voc),
          i_sc: parseFloat(fields.isc),
          alpha_sc: parseFloat(fields.alphaisc),
          beta_voc: parseFloat(fields.betavoc),
          gamma_pmp: parseFloat(fields.gamma),
          cells_in_series: parseInt(fields.cells, 10),
          area_m2: parseFloat(fields.area),
        };
        if (Object.values(nums).some((v) => isNaN(v))) {
          setStatus({ kind: "error", text: "Fill in all module fields." });
          setFitting(false);
          return;
        }
        const form = { type: "module" as const, celltype, ...nums };
        const res = await fitModule(form);
        specs = buildFittedModule(form, res.params);
        rawParams = { ...(specs as ModuleSpecs)._custom, name };
      } else {
        const pacN = parseFloat(pac);
        const etaN = parseFloat(eta);
        const vdcmaxN = parseFloat(vdcmax) || 600;
        const idcmaxN = idcmax ? parseFloat(idcmax) : NaN;
        if (isNaN(pacN) || isNaN(etaN)) {
          setStatus({ kind: "error", text: "Fill in AC power and efficiency." });
          setFitting(false);
          return;
        }
        const form = { type: "inverter" as const, pac: pacN, eta_nom: etaN, vdcmax: vdcmaxN };
        const res = await fitInverter(form);
        specs = buildFittedInverter(form, res.params, isNaN(idcmaxN) ? null : idcmaxN);
        rawParams = { ...(specs as InverterSpecs)._custom, name };
      }
      specs = { ...specs, name };
      await saveCustomEquipment({ kind, name, params: rawParams });
      setStatus({ kind: "ok", text: `✓ Fitted & saved as "${name}".` });
      reload();
      onSelect(specs);
    } catch (e) {
      setStatus({ kind: "error", text: e instanceof ApiClientError || e instanceof StorageError ? e.message : "Fit failed." });
    } finally {
      setFitting(false);
    }
  }

  async function handleDelete(entryName: string) {
    setSaved((prev) => {
      const next = { ...prev };
      delete next[entryName];
      return next;
    });
    try {
      await deleteCustomEquipmentByName(kind, entryName);
    } catch {
      // best-effort
    }
  }

  function handleSelectSaved(entryName: string, raw: Record<string, unknown>) {
    onSelect(kind === "module" ? moduleSpecsFromRaw(entryName, raw) : inverterSpecsFromRaw(entryName, raw));
  }

  const savedEntries = Object.entries(saved);

  return (
    <div className="space-y-4">
      {savedEntries.length > 0 && (
        <div className="space-y-1.5">
          <Label className="text-xs">Saved custom {kind}s</Label>
          {savedEntries.map(([entryName, raw]) => (
            <div key={entryName} className="flex items-center gap-2 border border-paper-200 p-2">
              <button
                type="button"
                onClick={() => handleSelectSaved(entryName, raw)}
                className={cn(
                  "flex-1 truncate text-left text-xs",
                  selected?.name === entryName && "font-medium text-solar-700"
                )}
              >
                {entryName}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(entryName)}
                className="text-ink-400 hover:text-negative"
                aria-label={`Delete ${entryName}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2.5 border-t border-paper-200 pt-3">
        <Label className="text-xs" info="fitDatasheet">Fit from datasheet</Label>
        <div>
          <Label className="mb-1 text-xs font-normal">{kind === "module" ? "Module" : "Inverter"} name</Label>
          <Input
            placeholder={kind === "module" ? "e.g. My 400W Panel" : "e.g. My 5kW Inverter"}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {kind === "module" ? (
          <>
            <div>
              <Label className="mb-1 text-xs font-normal" info="cellTechnology">Cell technology</Label>
              <Select value={celltype} onValueChange={(v) => setCelltype(v as typeof celltype)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CELL_TECHS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {MODULE_FIELDS.map((f) => (
                <div key={f.key}>
                  <Label className="mb-1 text-xs font-normal" info={f.info}>{f.label}</Label>
                  <Input
                    type="number"
                    step={f.step}
                    placeholder={f.placeholder}
                    value={fields[f.key] ?? ""}
                    onChange={(e) => setFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  />
                  {f.hint && <p className="mt-0.5 text-xs text-ink-400">{f.hint}</p>}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label className="mb-1 text-xs font-normal" info="inverterAcPower">Rated AC power (W)</Label>
              <Input type="number" placeholder="5000" value={pac} onChange={(e) => setPac(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1 text-xs font-normal" info="inverterEfficiency">Efficiency (%)</Label>
              <Input type="number" step="0.1" placeholder="96.0" value={eta} onChange={(e) => setEta(e.target.value)} />
              <p className="mt-0.5 text-xs text-ink-400">CEC weighted efficiency — typically 93–98%</p>
            </div>
            <div>
              <Label className="mb-1 text-xs font-normal" info="maxDcVoltage">Max DC voltage (V)</Label>
              <Input type="number" placeholder="600" value={vdcmax} onChange={(e) => setVdcmax(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1 text-xs font-normal" info="maxDcCurrent">Max DC current (A)</Label>
              <Input type="number" step="0.1" placeholder="e.g. 264" value={idcmax} onChange={(e) => setIdcmax(e.target.value)} />
              <p className="mt-0.5 text-xs text-ink-400">Total Idcmax across all MPPT channels</p>
            </div>
          </div>
        )}

        <Button type="button" variant="outline" size="sm" disabled={fitting} onClick={handleFit}>
          {fitting ? "Fitting…" : kind === "module" ? "Fit & use module" : "Save & use inverter"}
        </Button>
        {status && (
          <p className={cn("text-xs", status.kind === "error" ? "text-negative" : "text-ink-500")}>{status.text}</p>
        )}
      </div>
    </div>
  );
}
