import { Sprout, Home, Mountain, Rows3, TriangleAlert } from "lucide-react";
import { StatTiles } from "./StatTiles";
import { MonthlyYieldChart } from "./MonthlyYieldChart";
import { DailyCurveChart } from "./DailyCurveChart";
import { HourlyProfileHeatmap } from "./HourlyProfileHeatmap";
import { deriveStats } from "@/lib/deriveStats";
import type { CalculateResponse, PvTech } from "@/lib/types";
import { hasHourly } from "@/lib/hourlyYear";
import { ResultsGroup } from "./ResultsGroup";
import { StepPlaceholder } from "@/components/ui/step-section";
import { InfoTip } from "@/components/ui/info-tip";

function Banner({
  icon: Icon,
  children,
}: {
  icon: typeof Sprout;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 border border-dashed border-paper-200 bg-paper-50 p-3 text-sm text-ink-600">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-blueprint-600" />
      <span>{children}</span>
    </div>
  );
}

export function ResultsDashboard({
  data,
  peakpower,
  pvtech,
}: {
  data: CalculateResponse;
  peakpower: number;
  pvtech: PvTech;
}) {
  const stats = deriveStats(data, peakpower, pvtech);
  const monthlyKwh = data.outputs.monthly.fixed.map((m) => Number(m.E_m.toFixed(1)));

  return (
    <div className="space-y-8">
      <ResultsGroup title="How much energy?" hint="The yearly total, what affects it, and how it spreads over the months.">
      {data.n_years > 1 && (
        <Banner icon={TriangleAlert}>
          Based on {data.n_years} years of historical data — P50 {data.p50.toLocaleString()} kWh/yr,
          P75 {data.p75.toLocaleString()} kWh/yr, P90 {data.p90.toLocaleString()} kWh/yr. <InfoTip id="p50p90" />
        </Banner>
      )}
      {!!data.fpv && (
        <Banner icon={Sprout}>
          Floating PV mode — water cooling applied · +{((data.fpv_factor - 1) * 100).toFixed(1)}% yield
          gain vs. ground-mount, via temperature coefficient correction.
        </Banner>
      )}
      {!!data.rooftop && (
        <Banner icon={Home}>
          Rooftop close-mount — cell temperature penalty applied · estimated yield reduction{" "}
          {((1 - data.fpv_factor) * 100).toFixed(1)}% vs. open-rack ground-mount.
        </Banner>
      )}
      <Banner icon={Mountain}>
        {data.usehorizon
          ? "Terrain horizon shading enabled — PVGIS local horizon profile applied; yield accounts for hills and mountains blocking early/late sun."
          : "Terrain horizon shading disabled — flat unobstructed horizon assumed; yield may be overstated for hilly sites."}
      </Banner>

      {data.row_shading_loss_pct != null && (
        <Banner icon={Rows3}>
          Row shading loss {data.row_shading_loss_pct.toFixed(1)}% — already subtracted from the yield, based on your
          row pitch. <InfoTip id="rowShadingLoss" />
        </Banner>
      )}

      <StatTiles stats={stats} />
      <MonthlyYieldChart monthlyKwh={monthlyKwh} />
      </ResultsGroup>

      <ResultsGroup
        title="When is it produced?"
        hint={
          data.n_years > 1
            ? `Averages use all ${data.n_years} years. The day-to-day range and the Every day view use the latest year.`
            : "The shape of a day, and how it changes with weather and season."
        }
      >
        {!hasHourly(data.hourly_kw) && (
          <StepPlaceholder>Calculate the yield again to see the day-to-day range and every day of the year.</StepPlaceholder>
        )}
        <DailyCurveChart hourlyProfiles={data.hourly_profiles} hourlyKw={data.hourly_kw} />
        <HourlyProfileHeatmap hourlyProfiles={data.hourly_profiles} hourlyKw={data.hourly_kw} />
      </ResultsGroup>
    </div>
  );
}
