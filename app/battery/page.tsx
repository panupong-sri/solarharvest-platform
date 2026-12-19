"use client";

import { useState } from "react";
import Link from "next/link";
import { BatteryConfigForm } from "@/components/battery/BatteryConfigForm";
import { BatteryResults } from "@/components/battery/BatteryResults";
import { SolarLoadPreview } from "@/components/battery/SolarLoadPreview";
import { ExportButtons } from "@/components/export/ExportButtons";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { StepPlaceholder, StepSection } from "@/components/ui/step-section";
import { useSolarHarvestStore } from "@/lib/store";
import { expandHourly, runBatteryOptimizer } from "@/lib/battery";
import { exportBatteryCsv } from "@/lib/csvExport";
import type { BatteryOptimizerResult } from "@/lib/battery";

export default function BatteryPage() {
  const { lastResult, lastSimulateResult, loadProfile, batteryConfig, setBatteryConfig } = useSolarHarvestStore();
  const [result, setResult] = useState<BatteryOptimizerResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const hourlyProfiles =
    batteryConfig.genSource === "simple" ? lastResult?.hourly_profiles : lastSimulateResult?.hourly_profiles;
  const hasGeneration = !!hourlyProfiles;
  const loadTotal = loadProfile.hourly.reduce((a, v) => a + v, 0);

  function handleRun() {
    if (!hourlyProfiles) return;
    if (loadTotal <= 0) {
      setError("Load profile is empty — build one on the Load panel first.");
      return;
    }
    setError(null);
    setIsRunning(true);
    // Yield to the browser so the button state repaints before the synchronous sweep runs.
    setTimeout(() => {
      try {
        const { genH, loadH } = expandHourly(hourlyProfiles, loadProfile.hourly, loadProfile.monthly);
        const sweep = runBatteryOptimizer(genH, loadH, {
          dod: batteryConfig.dod / 100,
          eta: batteryConfig.eta / 100,
          cycles: batteryConfig.cycles,
          crate: batteryConfig.crate,
          cost: batteryConfig.cost,
          capMax: batteryConfig.capMax,
          buyPrice: batteryConfig.buyPrice,
          fitPrice: batteryConfig.fitPrice,
        });
        setResult(sweep);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Sweep failed.");
      } finally {
        setIsRunning(false);
      }
    }, 0);
  }

  return (
    <div className="space-y-12">
      <StepSection
        n={1}
        title="Set up the battery and prices"
        hint={
          <>
            First calculate a yield on the{" "}
            <Link href="/simple" className="text-blueprint-600 hover:underline">
              Simple Cal
            </Link>{" "}
            or{" "}
            <Link href="/advanced" className="text-blueprint-600 hover:underline">
              Advanced Cal
            </Link>{" "}
            tab and build a{" "}
            <Link href="/load" className="text-blueprint-600 hover:underline">
              load profile
            </Link>
            . Then choose a battery type, enter your prices and find the best size.
          </>
        }
      >
        <BatteryConfigForm
          config={batteryConfig}
          onChange={setBatteryConfig}
          onRun={handleRun}
          isRunning={isRunning}
          hasGeneration={hasGeneration}
          loadDailyKwh={loadTotal}
        />
        {error && (
          <AnnotatedCard accent="blueprint" className="border-negative text-negative">
            {error}
          </AnnotatedCard>
        )}
      </StepSection>

      <StepSection
        n={2}
        title="Compare solar with your load"
        hint="See when solar is left over and when it falls short. A battery moves energy from one to the other."
      >
        {hourlyProfiles && loadTotal > 0 ? (
          <SolarLoadPreview hourlyProfiles={hourlyProfiles} lpHourly={loadProfile.hourly} lpMonthly={loadProfile.monthly} />
        ) : (
          <StepPlaceholder>This needs a yield result from the source chosen in Step 1, and a load profile.</StepPlaceholder>
        )}
      </StepSection>

      <StepSection
        n={3}
        title="Review the recommended size"
        hint="Check how much the battery helps and how long it takes to pay back. Export the results if you need them."
      >
        {result ? (
          <div className="space-y-4">
            <div className="flex justify-end">
              <ExportButtons onCsv={() => exportBatteryCsv(result)} />
            </div>
            <BatteryResults result={result} chemistry={batteryConfig.chemistry} buyPrice={batteryConfig.buyPrice} />
          </div>
        ) : (
          <StepPlaceholder>Click Find optimal battery size in Step 1 to see the recommendation.</StepPlaceholder>
        )}
      </StepSection>
    </div>
  );
}
