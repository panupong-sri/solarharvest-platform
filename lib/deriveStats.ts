import type { CalculateResponse, PvTech } from "./types";

/** STC module efficiency and typical fill factor per PV technology — ported
 * verbatim from pv-calculator.html's renderResults() ETA_STC / FF_TYP tables. */
const ETA_STC: Record<PvTech, number> = { crystSi: 0.185, CIS: 0.13, CdTe: 0.16, Unknown: 0.15 };
const FF_TYP: Record<PvTech, number> = { crystSi: 0.8, CIS: 0.72, CdTe: 0.74, Unknown: 0.76 };

/** Global average grid carbon intensity used for the CO2-offset estimate, in tCO2/kWh. */
const GRID_CO2_PER_KWH = 0.000475;

export type DerivedStats = {
  annualKwh: number;
  dailyKwh: number;
  specificYield: number;
  irradiationKwhM2: number | null;
  energyDensity: number;
  estAreaM2: number;
  performanceRatio: number | null;
  performanceRatioColor: "positive" | "neutral" | "negative" | null;
  fillFactor: number;
  co2OffsetTonnes: number;
  capacityFactorPct: number;
};

export function deriveStats(
  data: CalculateResponse,
  peakpower: number,
  pvtech: PvTech
): DerivedStats {
  const fixed = data.outputs.totals.fixed;
  const eta = ETA_STC[pvtech] ?? 0.15;
  const ff = FF_TYP[pvtech] ?? 0.76;
  const estAreaM2 = peakpower / eta;
  const energyDensity = fixed.E_y / estAreaM2;
  const irr = fixed["H(i)_y"];
  const performanceRatio = irr ? (fixed.E_y / (irr * peakpower)) * 100 : null;
  const capacityFactorPct = (fixed.E_y / (peakpower * 8760)) * 100;
  const co2OffsetTonnes = fixed.E_y * GRID_CO2_PER_KWH;

  return {
    annualKwh: fixed.E_y,
    dailyKwh: fixed.E_d,
    specificYield: fixed.E_y / peakpower,
    irradiationKwhM2: irr,
    energyDensity,
    estAreaM2,
    performanceRatio,
    performanceRatioColor:
      performanceRatio == null ? null : performanceRatio >= 80 ? "positive" : performanceRatio >= 65 ? "neutral" : "negative",
    fillFactor: ff,
    co2OffsetTonnes,
    capacityFactorPct,
  };
}

/** Average 24-hour generation curve across all 12 months — ported from renderDailyCurve(). */
export function averageDailyCurve(hourlyProfiles: Record<string, number[]>): number[] {
  const sums = Array<number>(24).fill(0);
  let monthsCounted = 0;
  for (let m = 1; m <= 12; m++) {
    const profile = hourlyProfiles[String(m)];
    if (profile) {
      profile.forEach((v, h) => (sums[h] += v));
      monthsCounted++;
    }
  }
  return sums.map((v) => (monthsCounted > 0 ? Number((v / monthsCounted).toFixed(3)) : 0));
}
