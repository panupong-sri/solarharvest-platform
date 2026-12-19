"use client";

/* eslint-disable react-hooks/refs -- react-compiler's ref-safety lint can't
   tell react-hook-form's Controller `field.ref` is a forwarding callback,
   not a raw ref object; this is RHF's standard controlled-input pattern. */

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useEffect, useImperativeHandle, useState } from "react";
import type { ControllerRenderProps } from "react-hook-form";
import { Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import { Compass } from "./Compass";
import { OrientationPreview } from "./OrientationPreview";
import { getOptimize, ApiClientError } from "@/lib/apiClient";
import { GAMMA_R, parseRoofPitch, SYSTEM_TYPES } from "@/lib/mounting";
import type { Location, Orientation, SystemConfig } from "@/lib/store";

const configSchema = z.object({
  peakpower: z.coerce.number().positive("Enter a size above 0 kWp.").max(1_000_000, "Enter at most 1,000,000 kWp."),
  loss: z.coerce.number().min(0).max(50),
  pvtech: z.enum(["crystSi", "CIS", "CdTe", "Unknown"]),
  tracking: z.preprocess((v) => Number(v), z.union([z.literal(0), z.literal(1), z.literal(2)])),
  azimuth: z.coerce.number().min(-180).max(180),
  tilt: z.coerce.number().min(0).max(90),
  years: z.coerce.number().int().min(1).max(5),
  fpv: z.boolean(),
  fpv_dt: z.coerce.number().min(0).max(20),
  rooftop: z.boolean(),
  rooftop_dt: z.coerce.number().min(0).max(20),
  usehorizon: z.boolean(),
});

// z.coerce/preprocess fields accept raw (e.g. string) input but resolve to a
// typed SystemConfig output — useForm's 3-generic form keeps the form state
// (input) and the submit handler's payload (output) distinctly typed.
type ConfigFormInput = z.input<typeof configSchema>;

/** z.coerce fields type field.value as `unknown` (any raw input is accepted) —
 * this wrapper narrows it back to a controlled <input type="number"> value. */
function NumberField({
  field,
  ...props
}: { field: ControllerRenderProps<ConfigFormInput, keyof ConfigFormInput> } & Omit<
  React.ComponentProps<typeof Input>,
  "value" | "onChange" | "name" | "ref"
>) {
  return (
    <Input
      type="number"
      value={field.value as number}
      onChange={(e) => field.onChange(e.target.value)}
      onBlur={field.onBlur}
      name={field.name}
      ref={field.ref}
      {...props}
    />
  );
}

/** The submit button lives on the page, outside the form. */
export const SYSTEM_CONFIG_FORM_ID = "system-config";

export const SYSTEM_CONFIG_TARGET = { id: "system-configuration", label: "System configuration" };

export type LiveConfig = Orientation & { peakpower: number };

export type SystemConfigFormHandle = {
  /** Writes to the live form so other unsaved edits are kept. */
  setPeakPower: (kwp: number) => void;
};

export function SystemConfigForm({
  ref,
  config,
  location,
  onLiveChange,
  onSubmit,
}: {
  ref?: React.Ref<SystemConfigFormHandle>;
  config: SystemConfig;
  location: Location | null;
  /** Called as the controls move, before anything is submitted. */
  onLiveChange: (live: LiveConfig) => void;
  onSubmit: (config: SystemConfig) => void;
}) {
  const form = useForm<ConfigFormInput, unknown, SystemConfig>({
    resolver: zodResolver(configSchema),
    defaultValues: config as ConfigFormInput,
  });

  useImperativeHandle(ref, () => ({
    setPeakPower: (kwp) => form.setValue("peakpower", kwp, { shouldValidate: true }),
  }));

  useEffect(() => {
    form.reset(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  const rawTracking = form.watch("tracking") as 0 | 1 | 2;
  const fpv = form.watch("fpv");
  const rooftop = form.watch("rooftop");
  // Panels on a roof cannot track, whatever was chosen before.
  const tracking = rooftop ? 0 : rawTracking;
  const tilt = Number(form.watch("tilt"));
  const azimuth = Number(form.watch("azimuth"));
  const peakpower = Number(form.watch("peakpower"));
  const loss = Number(form.watch("loss"));
  const pvtech = form.watch("pvtech") as SystemConfig["pvtech"];
  const rooftopDt = Number(form.watch("rooftop_dt"));
  const fpvDt = Number(form.watch("fpv_dt"));

  useEffect(() => {
    onLiveChange({ tilt, azimuth, tracking, rooftop, fpv, peakpower });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tilt, azimuth, tracking, rooftop, fpv, peakpower]);

  const sysType: "farm" | "rooftop" | "fpv" = fpv ? "fpv" : rooftop ? "rooftop" : "farm";

  function setSysType(next: "farm" | "rooftop" | "fpv") {
    form.setValue("fpv", next === "fpv");
    form.setValue("rooftop", next === "rooftop");
    if (next === "rooftop") form.setValue("tracking", 0);
  }

  const [roofPitchInput, setRoofPitchInput] = useState("");
  const [optimizing, setOptimizing] = useState(false);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);
  const [optimizeResult, setOptimizeResult] = useState<{
    tilt: number;
    azimuth: number;
    kwh: number;
  } | null>(null);

  async function handleFindOptimal() {
    if (!location) return;
    setOptimizing(true);
    setOptimizeError(null);
    try {
      const res = await getOptimize({ lat: location.lat, lon: location.lon, peakpower, loss, pvtech });
      setOptimizeResult({ tilt: res.optimal_tilt, azimuth: res.optimal_azimuth, kwh: res.annual_kwh_optimal });
    } catch (e) {
      setOptimizeError(e instanceof ApiClientError ? e.message : "Could not find optimal angles.");
    } finally {
      setOptimizing(false);
    }
  }

  function applyOptimal() {
    if (!optimizeResult) return;
    form.setValue("tilt", optimizeResult.tilt);
    form.setValue("azimuth", optimizeResult.azimuth);
  }

  const rooftopPenaltyPct = (GAMMA_R[pvtech] ?? 0.4) * rooftopDt;
  const fpvGainPct = (GAMMA_R[pvtech] ?? 0.4) * fpvDt;

  return (
    <AnnotatedCard id={SYSTEM_CONFIG_TARGET.id} accent="solar" className="space-y-5 scroll-mt-20">
      <AnnotationLabel>{SYSTEM_CONFIG_TARGET.label}</AnnotationLabel>

      <Form {...form}>
        <form
          id={SYSTEM_CONFIG_FORM_ID}
          onSubmit={form.handleSubmit((c) => onSubmit({ ...c, tracking: c.rooftop ? 0 : c.tracking }))}
          className="space-y-5"
        >
          <FormField
            control={form.control}
            name="tracking"
            render={({ field }) => (
              <FormItem>
                <FormLabel info="trackingType">Tracking type</FormLabel>
                <div className="flex gap-1.5">
                  {([0, 1, 2] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={rooftop && t !== 0}
                      onClick={() => field.onChange(t)}
                      className={cn(
                        "flex-1 border px-2 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-45",
                        tracking === t
                          ? "border-solar-500 bg-solar-50 text-solar-700"
                          : "border-paper-200 text-ink-600",
                      )}
                    >
                      {t === 0 ? "Fixed" : t === 1 ? "Single-Axis" : "Dual-Axis"}
                    </button>
                  ))}
                </div>
                {rooftop && (
                  <p className="text-xs text-ink-600">Rooftop panels are fixed, so tracking is not available.</p>
                )}
              </FormItem>
            )}
          />

          <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_300px]">
            <div className="space-y-5">
              {tracking !== 2 && (
                <>
                  <FormField
                    control={form.control}
                    name="tilt"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between">
                          <FormLabel info={tracking === 1 ? "tiltSingleAxis" : "tilt"}>Tilt angle</FormLabel>
                          <span className="font-mono text-xs text-solar-700">{Number(field.value)}°</span>
                        </div>
                        <FormControl>
                          <Slider
                            min={0}
                            max={90}
                            step={1}
                            value={[Number(field.value)]}
                            onValueChange={([v]) => field.onChange(v)}
                          />
                        </FormControl>
                        <p className="text-xs text-ink-400">0° = flat · 90° = vertical</p>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="azimuth"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between">
                          <FormLabel info={tracking === 1 ? "axisSimple" : "azimuth"}>{tracking === 1 ? "Tracking axis direction" : "Azimuth angle"}</FormLabel>
                          <span className="font-mono text-xs text-solar-700">{Number(field.value)}°</span>
                        </div>
                        <FormControl>
                          <Slider
                            min={-180}
                            max={180}
                            step={1}
                            value={[Number(field.value)]}
                            onValueChange={([v]) => field.onChange(v)}
                          />
                        </FormControl>
                        <p className="text-xs text-ink-400">
                          {tracking === 1
                            ? "0° = N–S axis (recommended) · ±90° = E–W axis"
                            : "0° = South · −90° = East · +90° = West"}
                        </p>
                      </FormItem>
                    )}
                  />

                  <Compass
                    azimuth={azimuth}
                    tracking={tracking}
                    prefix={tracking === 1 ? "Axis oriented" : "Panel faces"}
                  />

                  {tracking === 0 && (
                    <div className="space-y-2 border border-dashed border-paper-200 p-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!location || optimizing}
                        onClick={handleFindOptimal}
                        className="w-full"
                      >
                        <Sun className="mr-1.5 h-3.5 w-3.5" />
                        {optimizing ? "Finding optimal angles…" : "Find optimal angles"}
                      </Button>
                      {optimizeError && <p className="text-xs text-negative">{optimizeError}</p>}
                      {optimizeResult && (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-600">
                          <span>
                            Suggested: <strong>{optimizeResult.tilt}°</strong> tilt ·{" "}
                            <strong>{optimizeResult.azimuth}°</strong> azimuth · est.{" "}
                            <strong>{optimizeResult.kwh.toLocaleString()}</strong> kWh/yr
                          </span>
                          <Button type="button" variant="ghost" size="sm" onClick={applyOptimal}>
                            Apply ↗
                          </Button>
                        </div>
                      )}
                      {!location && <p className="text-xs text-ink-400">Pick a location on the map to enable this.</p>}
                    </div>
                  )}
                </>
              )}

              {tracking === 2 && (
                <p className="border border-dashed border-paper-200 bg-paper-50 p-3 text-xs text-ink-600">
                  Dual-axis tracking — panels follow the sun in both azimuth and elevation. No orientation needed.
                </p>
              )}
            </div>
            <OrientationPreview tilt={tilt} azimuth={azimuth} tracking={tracking} latDeg={location?.lat ?? 15} />
          </div>

          <div className="space-y-3 border-t border-paper-200 pt-4">
            <FormLabel info="systemType">System type</FormLabel>
            <div className="flex gap-1.5">
              {SYSTEM_TYPES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setSysType(t.key)}
                  className={cn(
                    "flex-1 border px-2 py-1.5 text-xs",
                    sysType === t.key ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
                  )}
                >
                  <span className="mr-1">{t.icon}</span>
                  {t.label}
                </button>
              ))}
            </div>

            {sysType === "rooftop" && (
              <div className="space-y-3 border border-dashed border-paper-200 p-3">
                <p className="text-xs text-ink-600">
                  Panels are close-mounted to the roof deck. Restricted airflow raises cell temperature vs. open rack,
                  causing a small yield penalty. Tracking is not applicable for rooftop.
                </p>
                <div>
                  <FormLabel className="text-xs" info="roofPitch">Roof pitch → tilt helper</FormLabel>
                  <Input
                    placeholder="e.g. 22 or 4:12"
                    value={roofPitchInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRoofPitchInput(val);
                      const deg = parseRoofPitch(val);
                      if (deg !== null) form.setValue("tilt", deg);
                    }}
                  />
                  <p className="mt-1 text-xs text-ink-400">Degrees or rise:run — auto-fills tilt above</p>
                </div>
                <FormField
                  control={form.control}
                  name="rooftop_dt"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel className="text-xs" info="rooftopTemp">Close-mount temp penalty</FormLabel>
                        <span className="font-mono text-xs text-solar-700">{Number(field.value)}°C</span>
                      </div>
                      <FormControl>
                        <Slider
                          min={0}
                          max={8}
                          step={1}
                          value={[Number(field.value)]}
                          onValueChange={([v]) => field.onChange(v)}
                        />
                      </FormControl>
                      <p className="text-xs text-positive">
                        Estimated yield penalty: −{rooftopPenaltyPct.toFixed(1)}% ({pvtech}, {rooftopDt}°C)
                      </p>
                    </FormItem>
                  )}
                />
              </div>
            )}

            {sysType === "fpv" && (
              <div className="space-y-3 border border-dashed border-paper-200 p-3">
                <p className="text-xs text-ink-600">
                  Floating PV panels are cooled by the water body beneath them, lowering cell temperature and increasing
                  yield.
                </p>
                <FormField
                  control={form.control}
                  name="fpv_dt"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel className="text-xs" info="waterCooling">Water cooling effect</FormLabel>
                        <span className="font-mono text-xs text-solar-700">{Number(field.value)}°C</span>
                      </div>
                      <FormControl>
                        <Slider
                          min={0}
                          max={15}
                          step={1}
                          value={[Number(field.value)]}
                          onValueChange={([v]) => field.onChange(v)}
                        />
                      </FormControl>
                      <p className="text-xs text-solar-700">
                        Estimated yield gain: +{fpvGainPct.toFixed(1)}% ({pvtech}, {fpvDt}°C)
                      </p>
                    </FormItem>
                  )}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 items-start gap-4 border-t border-paper-200 pt-4">
            <FormField
              control={form.control}
              name="peakpower"
              render={({ field }) => (
                <FormItem>
                  <FormLabel info="peakPower">Peak power (kWp)</FormLabel>
                  <FormControl>
                    <NumberField field={field} step="any" />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="loss"
              render={({ field }) => (
                <FormItem>
                  <FormLabel info="systemLosses">System losses (%)</FormLabel>
                  <FormControl>
                    <NumberField field={field} step="1" />
                  </FormControl>
                  <FormMessage className="text-xs" />
                  <p className="text-xs text-ink-400">Cables, inverter, soiling</p>
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="pvtech"
            render={({ field }) => (
              <FormItem>
                <FormLabel info="pvTechnology">Module technology</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="crystSi">Crystalline silicon</SelectItem>
                    <SelectItem value="CIS">CIS thin-film</SelectItem>
                    <SelectItem value="CdTe">CdTe thin-film</SelectItem>
                    <SelectItem value="Unknown">Unknown / generic</SelectItem>
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="years"
            render={({ field }) => (
              <FormItem>
                <FormLabel info="historicalYears">Historical years for P50/P90</FormLabel>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 5].map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => field.onChange(y)}
                      className={cn(
                        "flex-1 border px-2 py-1.5 text-xs",
                        Number(field.value) === y
                          ? "border-solar-500 bg-solar-50 text-solar-700"
                          : "border-paper-200 text-ink-600",
                      )}
                    >
                      {y} yr{y > 1 ? "s" : ""}
                    </button>
                  ))}
                </div>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="usehorizon"
            render={({ field }) => (
              <FormItem>
                <FormLabel info="terrainHorizon">Terrain horizon shading</FormLabel>
                <div className="flex items-center gap-2">
                  <div className="flex gap-1.5">
                    {[
                      { v: true, label: "On (PVGIS)" },
                      { v: false, label: "Off" },
                    ].map((opt) => (
                      <button
                        key={String(opt.v)}
                        type="button"
                        onClick={() => field.onChange(opt.v)}
                        className={cn(
                          "border px-2 py-1.5 text-xs",
                          field.value === opt.v
                            ? "border-solar-500 bg-solar-50 text-solar-700"
                            : "border-paper-200 text-ink-600",
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-ink-400">Reduces yield when sun is blocked by terrain</span>
                </div>
              </FormItem>
            )}
          />
        </form>
      </Form>
    </AnnotatedCard>
  );
}
