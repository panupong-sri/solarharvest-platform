"use client";

import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { LayoutConfigForm } from "./LayoutConfigForm";
import type { ConfigTarget } from "./controls";
import { estimateLand } from "@/lib/landEstimate";
import type { LayoutConfigState, Orientation } from "@/lib/store";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

const fmt = (n: number, digits = 0) => n.toLocaleString("en-US", { maximumFractionDigits: digits });

/** Single point mode: the site area a simulated capacity would need. */
export function LandRequiredCard({
  kwp,
  layoutConfig,
  onChange,
  orient,
  latDeg,
  configTarget,
}: {
  kwp: number;
  layoutConfig: LayoutConfigState;
  onChange: (partial: Partial<LayoutConfigState>) => void;
  orient: Orientation;
  latDeg: number;
  configTarget: ConfigTarget;
}) {
  const land = estimateLand(kwp, layoutConfig, orient);
  const title = orient.fpv ? "Water area required" : orient.rooftop ? "Roof area required" : "Land required";

  const stats: { label: string; info: DefinitionId; value: string; unit: string }[] = land
    ? [
        { label: "Area", info: "landArea", value: fmt(land.areaM2), unit: "m²" },
        { label: "Hectares", info: "hectares", value: fmt(land.areaM2 / 10000, 3), unit: "ha" },
        { label: "Panels", info: "panelsNeeded", value: fmt(land.modules), unit: "" },
        { label: "Land intensity", info: "landIntensity", value: fmt(land.wpPerM2), unit: "Wp/m²" },
      ]
    : [];

  return (
    <AnnotatedCard accent="blueprint" className="space-y-5">
      <div>
        <AnnotationLabel info="landRequired">{title}</AnnotationLabel>
        <p className="mt-1 text-sm text-ink-600">
          {`Estimated site area for ${fmt(kwp, 2)} kWp, using the current mounting and the assumptions below.`}
        </p>
      </div>

      {land ? (
        <>
          <div className="grid grid-cols-2 gap-px border border-paper-200 bg-paper-200 sm:grid-cols-4">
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
            {`Assumes a square site of about ${fmt(land.sideM)} × ${fmt(land.sideM)} m. Irregular sites need more. To check a real site, switch to Polygon and trace it.`}
          </p>
        </>
      ) : (
        <p className="text-sm text-negative">
          Enter a module size, power and utilization above zero to see the area.
        </p>
      )}

      <details open={land ? undefined : true}>
        <summary className="cursor-pointer text-sm text-blueprint-600">Adjust assumptions</summary>
        <div className="mt-4">
          <LayoutConfigForm
            config={layoutConfig}
            orient={orient}
            latDeg={latDeg}
            onChange={onChange}
            configTarget={configTarget}
            siteDrawn={false}
          />
        </div>
      </details>
    </AnnotatedCard>
  );
}
