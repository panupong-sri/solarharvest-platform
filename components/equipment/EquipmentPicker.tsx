"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import {
  searchEquipment,
  getEquipmentSpecs,
  ApiClientError,
} from "@/lib/apiClient";
import { CustomEquipmentPanel } from "./CustomEquipmentPanel";
import type {
  EquipmentKind,
  ModuleSpecs,
  InverterSpecs,
} from "@/lib/types";
import type { ModuleFilterSignal, InverterFilterSignal } from "@/lib/equipmentFilters";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

type Specs = ModuleSpecs | InverterSpecs;

type SpecRow = [label: string, info: DefinitionId, value: string];

function specRows(kind: EquipmentKind, d: Specs): SpecRow[] {
  if (kind === "module") {
    const m = d as ModuleSpecs;
    return [
      ["Technology", "cellTechnology", m.Technology],
      ["Pmax (STC)", "pmax", `${m.Pmax_W} W`],
      ["Efficiency", "moduleEfficiency", `${m.eta_pct} %`],
      ["Vmp", "vmp", `${m.Vmp_V} V`],
      ["Imp", "imp", `${m.Imp_A} A`],
      ["Voc", "voc", `${m.Voc_V} V`],
      ["Isc", "isc", `${m.Isc_A} A`],
      ["Temp coeff Pmax", "tempCoeffPmax", `${m.gamma_r} %/°C`],
      ["Temp coeff Voc", "tempCoeffVoc", `${m.beta_oc} V/°C`],
      ["Cells in series", "cellsInSeries", String(m.N_s)],
      ["Module area", "moduleArea", `${m.area_m2} m²`],
    ];
  }
  const i = d as InverterSpecs;
  return [
    ["AC power", "inverterAcPower", `${i.Paco_W} W`],
    ["DC power", "inverterDcPower", `${i.Pdco_W} W`],
    ["Efficiency", "inverterEfficiency", `${i.eta_pct} %`],
    ["MPPT window", "mpptWindow", `${i.Mppt_low_V}–${i.Mppt_high_V} V`],
    ...(i._custom
      ? ([
          ["Max DC voltage", "maxDcVoltage", `${i.Vdcmax_V} V`],
          ["Max DC current", "maxDcCurrent", i.Idcmax_A != null ? `${i.Idcmax_A} A` : "—"],
        ] as SpecRow[])
      : ([
          ["MPPT upper limit (used as voltage limit)", "mpptUpperLimit", `${i.Vdcmax_V} V`],
          ["Rated DC current (not a limit)", "ratedDcCurrent", i.Idc_rated_A != null ? `${i.Idc_rated_A} A` : "—"],
        ] as SpecRow[])),
  ];
}

export function EquipmentPicker({
  kind,
  label,
  accent,
  selected,
  onSelect,
  filterSignal,
}: {
  kind: EquipmentKind;
  label: string;
  accent: "blueprint" | "solar";
  selected: Specs | null;
  onSelect: (specs: Specs) => void;
  /** Pushed by the Project Setup advisor. A new `nonce` re-applies the values. */
  filterSignal?: ModuleFilterSignal | InverterFilterSignal | null;
}) {
  const [source, setSource] = useState<"cec" | "custom">("cec");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [specLoading, setSpecLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Module filters
  const [stcMin, setStcMin] = useState("");
  const [stcMax, setStcMax] = useState("");
  const [iscMax, setIscMax] = useState<number | undefined>(undefined);
  // Inverter filters
  const [pacoMin, setPacoMin] = useState("");
  const [pacoMax, setPacoMax] = useState("");
  const [mpptHighMin, setMpptHighMin] = useState("");

  const [advisorNote, setAdvisorNote] = useState<string | null>(null);

  // Adjust local filter state during render when a new advisor signal arrives
  // (React's documented pattern for "reset state on prop change" — avoids an
  // effect + cascading re-render for what's really a derived reset).
  const [appliedNonce, setAppliedNonce] = useState<number | undefined>(undefined);
  if (filterSignal && filterSignal.nonce !== appliedNonce) {
    setAppliedNonce(filterSignal.nonce);
    setAdvisorNote(filterSignal.note);
    if (kind === "module") {
      const f = filterSignal as ModuleFilterSignal;
      setStcMin(f.stcMin != null ? String(f.stcMin) : "");
      setStcMax(f.stcMax != null ? String(f.stcMax) : "");
      setIscMax(f.iscMax);
    } else {
      const f = filterSignal as InverterFilterSignal;
      setPacoMin(f.pacoMin != null ? String(f.pacoMin) : "");
      setPacoMax(f.pacoMax != null ? String(f.pacoMax) : "");
      setMpptHighMin(f.mpptHighMin != null ? String(f.mpptHighMin) : "");
    }
    setQuery("");
  }

  function clearFilters() {
    setStcMin("");
    setStcMax("");
    setIscMax(undefined);
    setPacoMin("");
    setPacoMax("");
    setMpptHighMin("");
    setAdvisorNote(null);
  }

  const filters =
    kind === "module"
      ? {
          stc_min: stcMin ? Number(stcMin) : undefined,
          stc_max: stcMax ? Number(stcMax) : undefined,
          isc_max: iscMax,
        }
      : {
          paco_min: pacoMin ? Number(pacoMin) : undefined,
          paco_max: pacoMax ? Number(pacoMax) : undefined,
          mppt_high_min: mpptHighMin ? Number(mpptHighMin) : undefined,
        };
  const filterKey = JSON.stringify(filters);
  const activeLimits = (
    kind === "module"
      ? [(stcMin || stcMax) && "power range", iscMax !== undefined && "Isc limit (× clears it)"]
      : [(pacoMin || pacoMax) && "AC power range", mpptHighMin && "MPPT top voltage"]
  ).filter(Boolean);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      setLoading(true);
      try {
        const res = await searchEquipment(kind, query, filters);
        if (!cancelled) setResults(res.results);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, query, filterKey]);

  async function handleSelect(name: string) {
    setSpecLoading(true);
    setError(null);
    try {
      const specs =
        kind === "module"
          ? await getEquipmentSpecs("module", name)
          : await getEquipmentSpecs("inverter", name);
      onSelect(specs);
    } catch (e) {
      setError(
        e instanceof ApiClientError ? e.message : "Could not load specs.",
      );
    } finally {
      setSpecLoading(false);
    }
  }

  return (
    <AnnotatedCard accent={accent} className="space-y-3">
      <AnnotationLabel info={kind === "module" ? "pvModule" : "inverter"}>{label}</AnnotationLabel>

      <div className="flex gap-1.5">
        {(["cec", "custom"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSource(s)}
            className={cn(
              "flex-1 border px-2 py-1.5 text-xs",
              source === s
                ? "border-solar-500 bg-solar-50 text-solar-700"
                : "border-paper-200 text-ink-600",
            )}
          >
            {s === "cec" ? "CEC Database" : "Custom specs"}
          </button>
        ))}
        <InfoTip id="equipmentSource" className="self-center" />
      </div>

      {source === "custom" && (
        <CustomEquipmentPanel
          kind={kind}
          selected={selected}
          onSelect={onSelect}
        />
      )}

      {source === "cec" && (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${kind}s…`}
              className="pl-8"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {kind === "module" ? (
              <>
                <span className="text-muted-foreground whitespace-nowrap">
                  Power (Wp) <InfoTip id="modulePower" />
                </span>
                <Input
                  type="number"
                  placeholder="Min"
                  value={stcMin}
                  onChange={(e) => setStcMin(e.target.value)}
                  className="h-7 w-20 px-2 text-xs"
                />
                <span className="text-muted-foreground">–</span>
                <Input
                  type="number"
                  placeholder="Max"
                  value={stcMax}
                  onChange={(e) => setStcMax(e.target.value)}
                  className="h-7 w-20 px-2 text-xs"
                />
              </>
            ) : (
              <>
                <span className="text-muted-foreground whitespace-nowrap">
                  AC Power (W) <InfoTip id="inverterAcPower" />
                </span>
                <Input
                  type="number"
                  placeholder="Min"
                  value={pacoMin}
                  onChange={(e) => setPacoMin(e.target.value)}
                  className="h-7 w-24 px-2 text-xs"
                />
                <span className="text-muted-foreground">–</span>
                <Input
                  type="number"
                  placeholder="Max"
                  value={pacoMax}
                  onChange={(e) => setPacoMax(e.target.value)}
                  className="h-7 w-24 px-2 text-xs"
                />
              </>
            )}
            <button
              type="button"
              onClick={clearFilters}
              title="Clear all filters"
              className="ml-auto flex h-6 w-6 items-center justify-center border border-paper-200 text-ink-500 hover:text-negative"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          {kind === "inverter" && (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-muted-foreground whitespace-nowrap">
                MPPT top ≥ (V) <InfoTip id="mpptTop" />
              </span>
              <Input
                type="number"
                placeholder="e.g. 800"
                value={mpptHighMin}
                onChange={(e) => setMpptHighMin(e.target.value)}
                className="h-7 w-24 px-2 text-xs"
              />
            </div>
          )}

          {advisorNote && (
            <p className="border border-dashed border-solar-300 bg-solar-50 px-2 py-1.5 text-[11px] leading-snug text-solar-700">
              {advisorNote}
            </p>
          )}

          <div className="max-h-48 overflow-y-auto border border-paper-200">
            {loading ? (
              <div className="p-3 font-mono text-xs text-muted-foreground uppercase">
                Searching…
              </div>
            ) : results.length === 0 ? (
              <div className="p-3 font-mono text-xs text-muted-foreground uppercase">
                No matches
                {activeLimits.length > 0 && (
                  <p className="mt-1 font-sans normal-case">
                    Try loosening: {activeLimits.join(", ")}
                    {query ? ", or the search text" : ""}.
                  </p>
                )}
              </div>
            ) : (
              results.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => handleSelect(name)}
                  className={cn(
                    "block w-full truncate border-b border-paper-100 px-3 py-1.5 text-left text-xs last:border-b-0 hover:bg-paper-50",
                    selected?.name === name && "bg-paper-100 font-medium",
                  )}
                >
                  {name.replace(/_/g, " ")}
                </button>
              ))
            )}
          </div>

          {error && <p className="text-xs text-negative">{error}</p>}
          {specLoading && (
            <p className="font-mono text-xs text-muted-foreground uppercase">
              Loading specs…
            </p>
          )}
        </>
      )}

      {selected && (
        <div className="border-t border-paper-200 pt-3">
          <div className="mb-2 text-sm font-medium text-ink-900">
            {selected.name.replace(/_/g, " ")}
          </div>
          <table className="w-full text-xs">
            <tbody>
              {specRows(kind, selected).map(([k, info, v]) => (
                <tr
                  key={k}
                  className="border-b border-paper-100 last:border-b-0"
                >
                  <td className="py-1 pr-2 text-muted-foreground">
                    {k} <InfoTip id={info} />
                  </td>
                  <td className="py-1 text-right font-mono text-ink-900">
                    {v}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AnnotatedCard>
  );
}
