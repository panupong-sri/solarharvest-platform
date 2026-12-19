"use client";

import { useMemo } from "react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { ConfigLink, type ConfigTarget } from "./controls";
import { LayoutConfigForm } from "./LayoutConfigForm";
import { SitePlan2D } from "./SitePlan2D";
import { geodesicArea } from "@/lib/roofLayout";
import { computeSitePlan } from "@/lib/sitePlan";
import type { LayoutConfigState, Orientation } from "@/lib/store";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

const int = (n: number) => Math.round(n).toLocaleString("en-US");

/** Panel count and 2D arrangement for the drawn polygon. Render it only when
 * the site is a polygon with at least three points. */
export function LayoutEstimationCard({
  layoutConfig,
  onChange,
  orient,
  latDeg,
  currentKwp,
  onUseKwp,
  capacityLabel,
  configTarget,
}: {
  layoutConfig: LayoutConfigState;
  onChange: (partial: Partial<LayoutConfigState>) => void;
  orient: Orientation;
  latDeg: number;
  currentKwp: number;
  onUseKwp: (kwp: number) => void;
  /** Name of the field the capacity is copied into. */
  capacityLabel: string;
  configTarget: ConfigTarget;
}) {
  const { tilt, azimuth, tracking, rooftop, fpv } = orient;
  const plan = useMemo(
    () => computeSitePlan({ ...layoutConfig, orient: { tilt, azimuth, tracking, rooftop, fpv } }),
    [layoutConfig, tilt, azimuth, tracking, rooftop, fpv],
  );
  const areaM2 = geodesicArea(layoutConfig.points);
  const kwp = plan ? Number(plan.kwp.toFixed(2)) : 0;
  const applied = kwp > 0 && Math.abs(currentKwp - kwp) < 0.005;

  const stats: { label: string; info: DefinitionId; value: string; unit: string }[] = plan
    ? [
        { label: "Panels", info: "panelsFit", value: int(plan.modules), unit: "" },
        { label: "Capacity", info: "layoutCapacity", value: plan.kwp.toLocaleString("en-US", { maximumFractionDigits: 1 }), unit: "kWp" },
        { label: "Rows", info: "rows", value: int(plan.rowCount), unit: "" },
        { label: "Site area", info: "siteArea", value: int(areaM2), unit: "m²" },
        { label: "Ground coverage", info: "groundCoverage", value: (plan.groundCoverage * 100).toFixed(0), unit: "%" },
        { label: "Land intensity", info: "landIntensity", value: areaM2 > 0 ? ((plan.kwp * 1000) / areaM2).toFixed(0) : "0", unit: "Wp/m²" },
      ]
    : [];

  return (
    <AnnotatedCard accent="blueprint" className="space-y-5">
      <div>
        <AnnotationLabel info="layoutEstimation">Layout estimation</AnnotationLabel>
        <p className="mt-1 text-sm text-ink-600">
          How panels fit inside your polygon, using the tilt, azimuth and tracking from{" "}
          <ConfigLink target={configTarget} />.
        </p>
      </div>

      {!plan ? (
        <p className="text-sm text-negative">Enter a module length and width to see the layout.</p>
      ) : (
        <>
          <SitePlan2D plan={plan} setbackM={layoutConfig.setbackM} />
          <div className="grid grid-cols-2 gap-px border border-paper-200 bg-paper-200 sm:grid-cols-3 lg:grid-cols-6">
            {stats.map((s) => (
              <div key={s.label} className="bg-card p-3">
                <div className="text-xs text-muted-foreground">
                  {s.label} <InfoTip id={s.info} />
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-ink-900">
                  {s.value}
                  {s.unit && <span className="ml-1 text-xs font-normal text-muted-foreground">{s.unit}</span>}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-ink-600">
            {plan.fitModules === 0
              ? "No panels fit. Reduce the edge setback or draw a larger site."
              : `The plan shows all ${int(plan.fitModules)} positions that fit. The panel count keeps ${layoutConfig.utilizationPct}% of them, leaving room for walkways and equipment.`}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={kwp <= 0 || applied}
              onClick={() => onUseKwp(kwp)}
            >
              {applied
                ? `${capacityLabel} set to ${kwp.toLocaleString("en-US")} kWp`
                : `Use ${kwp.toLocaleString("en-US")} kWp`}
            </Button>
            {!applied && kwp > 0 && (
              <span className="text-xs text-ink-600">
                {capacityLabel} is now {currentKwp.toLocaleString("en-US")} kWp. The yield uses that value until you
                change it.
              </span>
            )}
          </div>
        </>
      )}

      <div className="border-t border-paper-200 pt-5">
        <LayoutConfigForm
          config={layoutConfig}
          orient={orient}
          latDeg={latDeg}
          onChange={onChange}
          configTarget={configTarget}
        />
      </div>
    </AnnotatedCard>
  );
}
