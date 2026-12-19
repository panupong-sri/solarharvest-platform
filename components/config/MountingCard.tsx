"use client";

import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { Compass } from "./Compass";
import { OrientationPreview } from "./OrientationPreview";
import type { AdvConfigState } from "@/lib/store";

export const MOUNTING_TARGET = { id: "mounting-orientation", label: "Mounting & orientation" };

/** Advanced Cal tab's system type, tracking and orientation. It sits next to the
 * layout estimation because these settings decide how many panels fit.
 * Independent of the Simple Cal tab's config. */
export function MountingCard({
  advConfig,
  onAdvConfigChange,
  latDeg,
}: {
  advConfig: AdvConfigState;
  onAdvConfigChange: (partial: Partial<AdvConfigState>) => void;
  latDeg: number;
}) {
  const { tracking, tilt, azimuth, fpv, rooftop, fpv_dt } = advConfig;
  const sysType: "farm" | "rooftop" | "fpv" = fpv ? "fpv" : rooftop ? "rooftop" : "farm";

  function setSysType(next: "farm" | "rooftop" | "fpv") {
    onAdvConfigChange({
      fpv: next === "fpv",
      rooftop: next === "rooftop",
      ...(next === "rooftop" ? { tracking: 0 as const } : {}),
    });
  }

  const showTilt = tracking === 0;
  const showAzimuth = tracking !== 2;

  return (
    <AnnotatedCard id={MOUNTING_TARGET.id} accent="solar" className="space-y-5 scroll-mt-20">
      <AnnotationLabel>{MOUNTING_TARGET.label}</AnnotationLabel>

      <div className="space-y-3">
        <Label className="text-xs" info="systemType">System Type</Label>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSysType("farm")}
            className={cn(
              "flex-1 border px-2 py-1.5 text-xs",
              sysType === "farm" ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
            )}
          >
            ⛰ Solar Farm
          </button>
          <button
            type="button"
            onClick={() => setSysType("rooftop")}
            className={cn(
              "flex-1 border px-2 py-1.5 text-xs",
              sysType === "rooftop" ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
            )}
          >
            🏠 Rooftop
          </button>
          <button
            type="button"
            onClick={() => setSysType("fpv")}
            className={cn(
              "flex-1 border px-2 py-1.5 text-xs",
              sysType === "fpv" ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
            )}
          >
            🌊 Floating (FPV)
          </button>
        </div>

        {sysType === "rooftop" && (
          <p className="border border-dashed border-paper-200 bg-paper-50 p-3 text-xs text-ink-600">
            ModelChain will use the <strong>close_mount_glass_glass</strong> SAPM temperature model (restricted airflow
            → higher cell temperatures → lower yield vs. open rack). Tracking is not applicable for rooftop
            installations.
          </p>
        )}

        {sysType === "fpv" && (
          <div className="space-y-3 border border-dashed border-paper-200 p-3">
            <p className="text-xs text-ink-600">
              Ambient temperature is reduced by the offset before ModelChain runs — water surface stays cooler than air.
              This propagates through the CEC cell temperature model for a physically accurate FPV result.
            </p>
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-xs" info="waterCoolingAdvanced">Water Cooling Offset (°C)</Label>
                <span className="font-mono text-xs text-solar-700">{fpv_dt} °C</span>
              </div>
              <Slider
                min={0}
                max={15}
                step={1}
                value={[fpv_dt]}
                onValueChange={([v]) => onAdvConfigChange({ fpv_dt: v })}
              />
              <p className="mt-1 text-xs text-solar-700">Typical water surface: 3–8°C cooler than ambient air</p>
            </div>
          </div>
        )}
      </div>

      {sysType !== "rooftop" && (
        <div>
          <Label className="mb-2 text-xs" info="trackingType">Mounting Type</Label>
          <div className="flex gap-1.5">
            {([0, 1, 2] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onAdvConfigChange({ tracking: t })}
                className={cn(
                  "flex-1 border px-2 py-1.5 text-xs",
                  tracking === t ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
                )}
              >
                {t === 0 ? "Fixed" : t === 1 ? "Single-Axis" : "Dual-Axis"}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          {showTilt && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <Label className="text-xs" info="tilt">Tilt angle</Label>
                <span className="font-mono text-xs text-solar-700">{tilt}°</span>
              </div>
              <Slider
                min={0}
                max={90}
                step={1}
                value={[tilt]}
                onValueChange={([v]) => onAdvConfigChange({ tilt: v })}
              />
              <p className="mt-2 text-xs text-ink-600">0° = flat · 90° = vertical</p>
            </div>
          )}
          {showAzimuth && (
            <>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <Label info={tracking === 1 ? "axisAdvanced" : "azimuth"} className="text-xs">{tracking === 1 ? "Tracking axis direction" : "Azimuth angle"}</Label>
                  <span className="font-mono text-xs text-solar-700">{azimuth}°</span>
                </div>
                <Slider
                  min={-180}
                  max={180}
                  step={1}
                  value={[azimuth]}
                  onValueChange={([v]) => onAdvConfigChange({ azimuth: v })}
                />
                <p className="mt-2 text-xs text-ink-600">
                  {tracking === 1
                    ? "0° = N–S axis (recommended) · ±90° = E–W axis"
                    : "0° = South · −90° = East · +90° = West"}
                </p>
              </div>
              <Compass
                azimuth={azimuth}
                tracking={tracking}
                prefix={tracking === 1 ? "Axis oriented" : "Panel faces"}
              />
            </>
          )}
          {tracking === 2 && (
            <p className="border border-dashed border-paper-200 bg-paper-50 p-3 text-xs text-ink-600">
              Dual-axis tracking follows the sun in both azimuth and elevation, so no orientation is needed.
            </p>
          )}
        </div>
        <OrientationPreview tilt={tilt} azimuth={azimuth} tracking={tracking} latDeg={latDeg} />
      </div>
    </AnnotatedCard>
  );
}
