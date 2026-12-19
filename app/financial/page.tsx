"use client";

import { useState } from "react";
import Link from "next/link";
import { FinancialInputsForm } from "@/components/financial/FinancialInputsForm";
import { CapexPanel } from "@/components/financial/CapexPanel";
import { OpexPanel } from "@/components/financial/OpexPanel";
import { FinancialResults } from "@/components/financial/FinancialResults";
import { EnergyBalanceCard } from "@/components/financial/EnergyBalanceCard";
import { ExportButtons } from "@/components/export/ExportButtons";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { StepPlaceholder, StepSection } from "@/components/ui/step-section";
import { useSolarHarvestStore } from "@/lib/store";
import { calculateFinancial, computeSelfConsumption } from "@/lib/financial";
import { exportFinancialCsv } from "@/lib/csvExport";
import { exportSimpleExcel } from "@/lib/exportExcel";
import type { FinancialResult, SelfConsumption } from "@/lib/financial";

export default function FinancialPage() {
  const {
    location,
    config,
    lastResult,
    lastSimulateResult,
    loadProfile,
    financialConfig,
    capexConfig,
    opexConfig,
    setFinancialConfig,
    setCapexConfig,
    setOpexConfig,
  } = useSolarHarvestStore();
  const [result, setResult] = useState<FinancialResult | null>(null);
  const [scResult, setScResult] = useState<SelfConsumption | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasLoadProfile = loadProfile.hourly.some((v) => v > 0);
  const kwp = financialConfig.source === "advanced" ? lastSimulateResult?.capacity_kwp ?? 0 : config.peakpower;

  function resolveSource() {
    if (financialConfig.source === "advanced") {
      if (!lastSimulateResult) return null;
      return {
        baseKwh: lastSimulateResult.annual_kwh,
        hourlyProfiles: lastSimulateResult.hourly_profiles,
      };
    }
    if (!lastResult) return null;
    const baseKwh =
      financialConfig.source === "simple-p90"
        ? lastResult.p90 || lastResult.outputs.totals.fixed.E_y
        : lastResult.p50 || lastResult.outputs.totals.fixed.E_y;
    return { baseKwh, hourlyProfiles: lastResult.hourly_profiles };
  }

  function handleCalculate() {
    const src = resolveSource();
    if (!src) {
      setError(`No generation data for "${financialConfig.source}" — run that calculation first.`);
      return;
    }
    setError(null);

    let selfConsumption: { scFrac: number; expFrac: number; fitRate: number } | undefined;
    let sc: SelfConsumption | null = null;
    if (financialConfig.useSelfConsumption && hasLoadProfile && src.hourlyProfiles) {
      sc = computeSelfConsumption(src.hourlyProfiles, loadProfile.hourly, loadProfile.monthly);
      const totalGen = sc.monthly_gen.reduce((a, v) => a + v, 0) || src.baseKwh;
      selfConsumption = {
        scFrac: sc.annual_sc / totalGen,
        expFrac: sc.annual_export / totalGen,
        fitRate: financialConfig.fitPrice,
      };
    }
    setScResult(sc);

    const calc = calculateFinancial({
      baseKwh: src.baseKwh,
      peakpower: kwp,
      cost: financialConfig.cost,
      subsidy: financialConfig.subsidy,
      tariff: financialConfig.tariff,
      escalationPct: financialConfig.escalationPct,
      degradationPct: financialConfig.degradationPct,
      discountPct: financialConfig.discountPct,
      om: financialConfig.om,
      lifeYears: financialConfig.lifeYears,
      selfConsumption,
    });
    setResult(calc);
  }

  return (
    <div className="space-y-12">
      <StepSection
        n={1}
        title="Estimate the costs (optional)"
        hint="No quote yet? Open each estimate and apply it to fill in the costs in Step 2. Skip this step if you know your costs."
      >
        <CapexPanel
          kwp={kwp}
          config={capexConfig}
          onChange={setCapexConfig}
          onApply={(mid) => setFinancialConfig({ cost: Math.round(mid) })}
        />
        <OpexPanel
          kwp={kwp}
          systemType={capexConfig.type}
          config={opexConfig}
          onChange={setOpexConfig}
          onApply={(mid) => {
            if (kwp > 0) setFinancialConfig({ om: Number((mid / kwp).toFixed(2)) });
          }}
        />
      </StepSection>

      <StepSection
        n={2}
        title="Enter the project inputs"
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
            tab. Then check the costs and prices and click Calculate.
          </>
        }
      >
        <FinancialInputsForm
          config={financialConfig}
          onChange={setFinancialConfig}
          onCalculate={handleCalculate}
          hasLoadProfile={hasLoadProfile}
        />
        {error && (
          <AnnotatedCard accent="blueprint" className="border-negative text-negative">
            {error}
          </AnnotatedCard>
        )}
      </StepSection>

      <StepSection
        n={3}
        title="Review the returns"
        hint="See when the project pays for itself and what it earns over its lifetime."
      >
        {result ? (
          <div className="space-y-4">
            <div className="flex justify-end">
              <ExportButtons
                onCsv={() => exportFinancialCsv(result)}
                onExcel={
                  lastResult && location
                    ? () =>
                        exportSimpleExcel(
                          lastResult,
                          {
                            lat: location.lat,
                            lon: location.lon,
                            peakpower: config.peakpower,
                            tilt: config.tilt,
                            azimuth: config.azimuth,
                            tracking: config.tracking,
                          },
                          {
                            cost: financialConfig.cost,
                            subsidy: financialConfig.subsidy,
                            tariff: financialConfig.tariff,
                            escalationPct: financialConfig.escalationPct,
                            degradationPct: financialConfig.degradationPct,
                            om: financialConfig.om,
                            discountPct: financialConfig.discountPct,
                            lifeYears: financialConfig.lifeYears,
                          }
                        )
                    : undefined
                }
              />
            </div>
            <FinancialResults result={result} netCost={financialConfig.cost - financialConfig.subsidy} lifeYears={financialConfig.lifeYears} />
            {scResult && <EnergyBalanceCard sc={scResult} />}
          </div>
        ) : (
          <StepPlaceholder>Click Calculate in Step 2 to see payback, NPV, IRR and LCOE.</StepPlaceholder>
        )}
      </StepSection>
    </div>
  );
}
