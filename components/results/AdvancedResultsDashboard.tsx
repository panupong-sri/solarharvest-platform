import { MonthlyYieldChart } from "./MonthlyYieldChart";
import { HourlyProfileHeatmap } from "./HourlyProfileHeatmap";
import { DailyCurveChart } from "./DailyCurveChart";
import { DurationCurve } from "./DurationCurve";
import { LossWaterfall } from "./LossWaterfall";
import { ResultsGroup } from "./ResultsGroup";
import { StepPlaceholder } from "@/components/ui/step-section";
import type { SimulateResponse } from "@/lib/types";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

export function AdvancedResultsDashboard({ data }: { data: SimulateResponse }) {
  const tiles: { label: string; info: DefinitionId; value: string; unit: string; note?: string }[] = [
    { label: "Annual generation", info: "annualGeneration", value: data.annual_kwh.toLocaleString(undefined, { maximumFractionDigits: 0 }), unit: "kWh / year" },
    { label: "Daily average", info: "dailyAverage", value: data.daily_kwh.toFixed(2), unit: "kWh / day" },
    { label: "Peak power", info: "peakOutput", value: data.peak_kw.toFixed(2), unit: "kW" },
    { label: "DC capacity", info: "dcCapacity", value: data.capacity_kwp.toFixed(2), unit: "kWp" },
    { label: "Specific yield", info: "specificYield", value: data.specific_yield.toFixed(0), unit: "kWh / kWp" },
    { label: "Irradiation", info: "irradiationAdvanced", value: data.irr_y != null ? data.irr_y.toFixed(0) : "—", unit: "kWh/m² / yr", note: "on the panel surface, not flat ground" },
    ...(data.row_shading_loss_pct != null
      ? [{ label: "Row shading loss", info: "rowShadingLoss" as const, value: data.row_shading_loss_pct.toFixed(1), unit: "% · already subtracted" }]
      : []),
  ];

  return (
    <div className="space-y-8">
      <ResultsGroup title="How much energy?" hint="The yearly total for this equipment, and how it spreads over the months.">
      <div className="border border-dashed border-paper-200 bg-paper-50 p-3 text-sm text-ink-600">
        {data.module.replace(/_/g, " ")} × {data.n_inverters}× {data.inverter.replace(/_/g, " ")}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="border border-paper-200 bg-card p-4">
            <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
            {t.label} <InfoTip id={t.info} />
          </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-ink-900">
              {t.value}
              {t.unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{t.unit}</span>}
            </div>
            {t.note && <div className="mt-1 text-xs text-muted-foreground">{t.note}</div>}
          </div>
        ))}
      </div>

      <MonthlyYieldChart monthlyKwh={data.monthly} />
      </ResultsGroup>

      <ResultsGroup title="When is it produced?" hint="The shape of a day, and how it changes with weather and season in a typical year.">
        <DailyCurveChart hourlyProfiles={data.hourly_profiles} hourlyKw={data.hourly_kw} />
        <HourlyProfileHeatmap hourlyProfiles={data.hourly_profiles} hourlyKw={data.hourly_kw} />
      </ResultsGroup>

      <ResultsGroup title="Where does the energy go?" hint="What is lost between sunlight and the grid, and whether the inverters are large enough.">
        {data.losses?.length && data.duration ? (
          <>
            <LossWaterfall
              stages={data.losses}
              trackerRows={data.row_shading_loss_pct != null && !data.losses.some((s) => s.id === "row_shading")}
            />
            <DurationCurve data={data.duration} annualKwh={data.annual_kwh} />
          </>
        ) : (
          <StepPlaceholder>Run the simulation again to see the losses and every day of the year.</StepPlaceholder>
        )}
      </ResultsGroup>
    </div>
  );
}
