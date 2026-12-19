"use client";

import { useEffect, useState } from "react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ApiClientError, getRecommendations } from "@/lib/apiClient";
import { HOT_CELL_C } from "@/lib/stringDesign";
import type { EquipmentKind, Recommendation, RecommendParams } from "@/lib/types";
import { InfoTip } from "@/components/ui/info-tip";

export const RECOMMENDED_ID = "recommended-equipment";

type Loaded = { key: string; results: Recommendation[]; error: string | null };

/** Ranked CEC models that fit the component already chosen. */
export function RecommendedEquipment({
  params,
  kind,
  onKindChange,
  canSwitch,
  selectedName,
  onUse,
}: {
  params: RecommendParams;
  kind: EquipmentKind;
  onKindChange: (kind: EquipmentKind) => void;
  /** Both components are chosen, so either one can be replaced. */
  canSwitch: boolean;
  selectedName?: string;
  onUse: (pick: Recommendation) => Promise<void>;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  const key = JSON.stringify(params);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      let next: Loaded;
      try {
        const res = await getRecommendations(JSON.parse(key) as RecommendParams);
        next = { key, results: res.results, error: null };
      } catch (e) {
        next = { key, results: [], error: e instanceof ApiClientError ? e.message : "Could not load suggestions." };
      }
      if (!cancelled) setLoaded(next);
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key]);

  const current = loaded?.key === key ? loaded : null;
  const noun = kind === "inverter" ? "inverters" : "modules";
  const other = kind === "inverter" ? "module" : "inverter";

  async function use(pick: Recommendation) {
    setApplying(pick.name);
    setApplyError(null);
    try {
      await onUse(pick);
    } catch (e) {
      setApplyError(e instanceof ApiClientError ? e.message : "Could not load specs.");
    } finally {
      setApplying(null);
    }
  }

  return (
    <AnnotatedCard id={RECOMMENDED_ID} accent="solar" className="scroll-mt-20 space-y-3">
      <AnnotationLabel info="recommended">Recommended {noun}</AnnotationLabel>

      {canSwitch && (
        <div className="flex gap-1.5">
          {(["inverter", "module"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => onKindChange(k)}
              className={cn(
                "flex-1 border px-2 py-1.5 text-xs",
                kind === k ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
              )}
            >
              {k === "inverter" ? "Inverters for this module" : "Modules for this inverter"}
            </button>
          ))}
        </div>
      )}

      <p className="text-xs text-ink-600">
        CEC matches for {params.target_kwp.toLocaleString()} kWp at a target DC/AC of {params.target_dcac.toFixed(2)}×,
        best first. <InfoTip id="dcAcRatio" />
      </p>

      {!current ? (
        <p className="font-mono text-xs text-muted-foreground uppercase">Finding matches…</p>
      ) : current.error ? (
        <p className="text-xs text-negative">{current.error}</p>
      ) : current.results.length === 0 ? (
        <p className="text-xs text-ink-600">
          No CEC {noun} fit this {other} at this system size. Try another {other}, target DC/AC ratio or system size.
        </p>
      ) : (
        <ul className="divide-y divide-paper-200 border border-paper-200">
          {current.results.map((r) => {
            const inUse = r.name === selectedName;
            return (
              <li key={r.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 text-xs">
                <div className="min-w-0 flex-1 basis-72 space-y-1">
                  <p className="text-sm font-medium break-words text-ink-900">
                    {r.name.replace(/_+/g, " ").trim()}{" "}
                    <span className="font-normal text-ink-600">
                      · {kind === "inverter" ? `${(r.size_W / 1000).toFixed(1)} kW` : `${r.size_W} Wp`}
                    </span>
                  </p>
                  <p className="text-ink-600">
                    {r.mps} modules × {r.strings_per_inv} string{r.strings_per_inv !== 1 ? "s" : ""} × {r.n_inverters}{" "}
                    inverter{r.n_inverters !== 1 ? "s" : ""} · {r.dc_kwp} kWp DC / {r.ac_kw} kW AC
                  </p>
                  <p className="flex flex-wrap gap-x-3 gap-y-0.5">
                    <span className={r.hot_ok ? "text-positive" : "text-solar-700"}>
                      {r.hot_ok ? "✓ stays in MPPT range when hot" : "⚠ drops below MPPT range when hot"}
                    </span>
                    {kind === "inverter" && !r.class_ok && (
                      <span className="text-ink-500">lower voltage class than the guideline</span>
                    )}
                    {!r.in_range && (
                      <span className="text-ink-500">
                        {r.size_W < params.size_min
                          ? "smaller than the guideline"
                          : r.size_W > params.size_max
                            ? "larger than the guideline"
                            : "higher current than the guideline"}
                      </span>
                    )}
                    {r.similar > 0 && (
                      <span className="text-ink-500">
                        +{r.similar} {kind === "inverter" ? "with the same ratings" : "more from this maker"}
                      </span>
                    )}
                  </p>
                </div>
                <span className="font-mono text-sm text-ink-900">{r.dc_ac.toFixed(2)}×</span>
                <Button
                  type="button"
                  size="sm"
                  variant={inUse ? "outline" : "solar"}
                  disabled={applying !== null}
                  onClick={() => use(r)}
                >
                  {applying === r.name ? "Loading…" : inUse ? "Use this layout" : "Use this"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {applyError && <p className="text-xs text-negative">{applyError}</p>}

      <p className="text-xs text-ink-500">
        Matched on voltage and power only, not price or availability. Hot means a {HOT_CELL_C} °C cell. The CEC library
        does not list maximum input voltage or current, so check both on the datasheet.
      </p>
    </AnnotatedCard>
  );
}
