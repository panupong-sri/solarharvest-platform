/**
 * Faithful port of the battery dispatch simulator and optimizer from
 * pv-calculator.html (_expandHourly, _simBattery, _findKnee,
 * runBatteryOptimizer — lines ~8636-8768). Correctness-critical: this is
 * money- and energy-adjacent math and must match the original numerically.
 */
import type { HourlyProfiles } from "./types";

export const LP_MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const LP_MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const LP_PRESETS: Record<string, number[]> = {
  residential: [0.2, 0.15, 0.12, 0.12, 0.15, 0.3, 0.6, 0.8, 0.6, 0.5, 0.45, 0.4,
    0.4, 0.38, 0.38, 0.4, 0.45, 0.7, 0.9, 1.0, 0.95, 0.85, 0.6, 0.3],
  office: [0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.2, 0.6, 0.9, 1.0, 0.95, 0.9,
    0.85, 0.9, 0.95, 0.95, 0.9, 0.7, 0.4, 0.2, 0.1, 0.1, 0.08, 0.05],
  industrial: [0.7, 0.7, 0.7, 0.7, 0.7, 0.8, 0.9, 1.0, 1.0, 0.95, 0.95, 0.95,
    0.7, 0.7, 0.7, 0.7, 0.7, 0.8, 0.9, 1.0, 1.0, 0.95, 0.8, 0.7],
  flat: Array(24).fill(1.0),
  daytime: [0, 0, 0, 0, 0, 0, 0.1, 0.4, 0.8, 1.0, 1.0, 1.0,
    0.9, 1.0, 1.0, 0.9, 0.7, 0.5, 0.2, 0.05, 0, 0, 0, 0],
};

export type BatteryChemistryKey = "LFP" | "NMC" | "VRLA" | "Custom";

export type BatteryChemistry = {
  label: string;
  dod: number; // percent, e.g. 90
  eta: number; // percent round-trip, e.g. 96
  cycles: number;
  note: string;
};

export const BAT_CHEM: Record<BatteryChemistryKey, BatteryChemistry> = {
  LFP: { label: "LFP (LiFePO4)", dod: 90, eta: 96, cycles: 4000, note: "Best cycle life · ideal for daily solar storage · tolerates partial SoC" },
  NMC: { label: "NMC (Lithium)", dod: 80, eta: 94, cycles: 2000, note: "Higher energy density · more common in EV-derived storage systems" },
  VRLA: { label: "Lead-Acid", dod: 50, eta: 80, cycles: 500, note: "Lowest upfront cost · heavy · shorter lifespan · lower DoD limit" },
  Custom: { label: "Custom", dod: 90, eta: 95, cycles: 3000, note: "Enter your own depth of discharge, efficiency and cycle warranty below" },
};

/** Applies a preset shape (0-1 relative weights) scaled to a target daily kWh total. */
export function applyPreset(presetKey: string, dailyKwh: number): number[] {
  const shape = LP_PRESETS[presetKey] ?? LP_PRESETS.flat;
  const total = shape.reduce((a, v) => a + v, 0);
  return shape.map((v) => Number(((v / total) * dailyKwh).toFixed(3)));
}

/** Builds an hourly load shape from time-block rows, e.g. [{start:7,end:18,kw:2}]. */
export function buildBlocksProfile(blocks: { start: number; end: number; kw: number }[]): number[] {
  const base = Array(24).fill(0);
  for (const { start, end, kw } of blocks) {
    for (let h = start; h < Math.min(end, 24); h++) base[h] = kw;
  }
  return base;
}

/** Expands 12 monthly-average 24h profiles into full 8760-hour generation/load series. */
export function expandHourly(
  hourlyProfiles: HourlyProfiles,
  lpHourly: number[],
  lpMonthly: number[]
): { genH: number[]; loadH: number[] } {
  const genH: number[] = [];
  const loadH: number[] = [];
  for (let m = 0; m < 12; m++) {
    const gp = hourlyProfiles[String(m + 1)] ?? Array(24).fill(0);
    const scale = lpMonthly[m] ?? 1.0;
    const days = LP_MONTH_DAYS[m];
    for (let d = 0; d < days; d++) {
      for (let h = 0; h < 24; h++) {
        genH.push(gp[h] || 0);
        loadH.push((lpHourly[h] || 0) * scale);
      }
    }
  }
  return { genH, loadH };
}

export type PreviewHourly = {
  genArr: number[];
  loadArr: number[];
  excess: number;
  deficit: number;
  direct: number;
  selfSuff: number;
  genRatio: number;
  days: number;
};

/** Ported from pv-calculator.html's _computePreviewHourly (~8936-8971).
 * monthIdx 0-11 = a specific month, 12 = annual weighted average. */
export function computePreviewHourly(hp: HourlyProfiles, lpHourly: number[], lpMonthly: number[], monthIdx: number): PreviewHourly {
  let genArr: number[];
  let loadArr: number[];
  if (monthIdx === 12) {
    genArr = Array(24).fill(0);
    loadArr = Array(24).fill(0);
    for (let m = 0; m < 12; m++) {
      const gp = hp[String(m + 1)] ?? Array(24).fill(0);
      const scale = lpMonthly[m] ?? 1.0;
      const days = LP_MONTH_DAYS[m];
      for (let h = 0; h < 24; h++) {
        genArr[h] += (gp[h] || 0) * days;
        loadArr[h] += (lpHourly[h] || 0) * scale * days;
      }
    }
    genArr = genArr.map((v) => Number((v / 365).toFixed(3)));
    loadArr = loadArr.map((v) => Number((v / 365).toFixed(3)));
  } else {
    const gp = hp[String(monthIdx + 1)] ?? Array(24).fill(0);
    const scale = lpMonthly[monthIdx] ?? 1.0;
    genArr = gp.map((v) => Number((v || 0).toFixed(3)));
    loadArr = lpHourly.map((v) => Number(((v || 0) * scale).toFixed(3)));
  }
  const days = monthIdx === 12 ? 365 : LP_MONTH_DAYS[monthIdx];
  let excess = 0;
  let deficit = 0;
  let direct = 0;
  for (let h = 0; h < 24; h++) {
    excess += Math.max(genArr[h] - loadArr[h], 0) * days;
    deficit += Math.max(loadArr[h] - genArr[h], 0) * days;
    direct += Math.min(genArr[h], loadArr[h]) * days;
  }
  const load = direct + deficit;
  const selfSuff = load > 0 ? (direct / load) * 100 : 0;
  const genTotal = direct + excess;
  const genRatio = load > 0 ? genTotal / load : 0;
  return { genArr, loadArr, excess, deficit, direct, selfSuff, genRatio, days };
}

export type AnnualPreview = {
  annExcess: number;
  annDeficit: number;
  annDirect: number;
  selfSuff: number;
  genRatio: number;
};

/** Ported from pv-calculator.html's _computeAnnualPreview (~8973-8993). */
export function computeAnnualPreview(hp: HourlyProfiles, lpHourly: number[], lpMonthly: number[]): AnnualPreview {
  let annExcess = 0;
  let annDeficit = 0;
  let annDirect = 0;
  for (let m = 0; m < 12; m++) {
    const gp = hp[String(m + 1)] ?? Array(24).fill(0);
    const scale = lpMonthly[m] ?? 1.0;
    const days = LP_MONTH_DAYS[m];
    for (let h = 0; h < 24; h++) {
      const g = gp[h] || 0;
      const l = (lpHourly[h] || 0) * scale;
      annExcess += Math.max(g - l, 0) * days;
      annDeficit += Math.max(l - g, 0) * days;
      annDirect += Math.min(g, l) * days;
    }
  }
  const annLoad = annDirect + annDeficit;
  const annGen = annDirect + annExcess;
  return {
    annExcess,
    annDeficit,
    annDirect,
    selfSuff: annLoad > 0 ? (annDirect / annLoad) * 100 : 0,
    genRatio: annLoad > 0 ? annGen / annLoad : 0,
  };
}

export type BatterySimResult = {
  annImport: number;
  annExport: number;
  annBatOut: number;
  mImport: number[];
  mExport: number[];
  mBatOut: number[];
};

/** Hourly battery dispatch simulation over a full year. dod/eta are fractions (0-1). */
export function simBattery(
  genH: number[],
  loadH: number[],
  capKwh: number,
  dod: number,
  eta: number,
  crate: number
): BatterySimResult {
  const usable = capKwh * dod;
  const maxPwr = capKwh * crate;
  const etaC = Math.sqrt(Math.max(eta, 0.01));
  const etaD = Math.sqrt(Math.max(eta, 0.01));
  let soc = usable * 0.5;
  let annImport = 0;
  let annExport = 0;
  let annBatOut = 0;
  const mImport: number[] = [];
  const mExport: number[] = [];
  const mBatOut: number[] = [];
  let idx = 0;

  for (let m = 0; m < 12; m++) {
    let mImp = 0;
    let mExp = 0;
    let mBat = 0;
    for (let d = 0; d < LP_MONTH_DAYS[m]; d++) {
      for (let h = 0; h < 24; h++, idx++) {
        const g = genH[idx] || 0;
        const l = loadH[idx] || 0;
        const net = g - l;
        if (net >= 0) {
          const chargeIn = Math.min(net, maxPwr, (usable - soc) / Math.max(etaC, 0.01));
          soc += chargeIn * etaC;
          mExp += net - chargeIn;
        } else {
          const needed = -net;
          const drain = Math.min(needed / Math.max(etaD, 0.01), maxPwr, soc);
          soc -= drain;
          const delivered = drain * etaD;
          mBat += delivered;
          mImp += needed - delivered;
        }
      }
    }
    mImport.push(mImp);
    mExport.push(mExp);
    mBatOut.push(mBat);
    annImport += mImp;
    annExport += mExp;
    annBatOut += mBat;
  }

  return { annImport, annExport, annBatOut, mImport, mExport, mBatOut };
}

export type SweepPoint = {
  cap: number;
  usable: number;
  selfSufficiency: number;
  selfConsumption: number;
  annImport: number;
  annExport: number;
  saving: number;
  payback: number;
  lcos: number;
  mImport: number[];
};

/** Diminishing-returns knee: first capacity step where self-sufficiency gain per kWh drops below 1pp/kWh. */
export function findKnee(sweep: SweepPoint[]): number {
  const THRESHOLD = 1.0;
  for (let i = 2; i < sweep.length; i++) {
    const dSS = sweep[i].selfSufficiency - sweep[i - 1].selfSufficiency;
    const dCap = sweep[i].cap - sweep[i - 1].cap;
    if (dCap > 0 && dSS / dCap < THRESHOLD) return i - 1;
  }
  return sweep.length - 1;
}

export type BatteryOptimizerInputs = {
  dod: number; // fraction 0-1
  eta: number; // fraction 0-1
  cycles: number;
  crate: number;
  cost: number; // $/kWh
  capMax: number; // kWh
  buyPrice: number; // $/kWh
  fitPrice: number; // $/kWh feed-in tariff
};

export type BatteryOptimizerResult = {
  sweep: SweepPoint[];
  kneeIdx: number;
  baseline: BatterySimResult;
  totalLoad: number;
  totalGen: number;
};

export function runBatteryOptimizer(
  genH: number[],
  loadH: number[],
  inputs: BatteryOptimizerInputs
): BatteryOptimizerResult {
  const { dod, eta, cycles, crate, cost, capMax, buyPrice, fitPrice } = inputs;
  const totalLoad = loadH.reduce((a, v) => a + v, 0);
  const totalGen = genH.reduce((a, v) => a + v, 0);
  const baseline = simBattery(genH, loadH, 0, dod, eta, crate);

  const CAP_STEP = 0.5;
  const numSteps = Math.floor(capMax / CAP_STEP);
  const sweep: SweepPoint[] = [];
  for (let i = 0; i <= numSteps; i++) {
    const cap = Number((i * CAP_STEP).toFixed(4));
    const sim = simBattery(genH, loadH, cap, dod, eta, crate);
    const usable = Number((cap * dod).toFixed(3));
    const selfSuff = totalLoad > 0 ? (1 - sim.annImport / totalLoad) * 100 : 0;
    const selfCons = totalGen > 0 ? (1 - sim.annExport / totalGen) * 100 : 0;
    const avoided = baseline.annImport - sim.annImport;
    const lostExp = baseline.annExport - sim.annExport;
    const saving = avoided * buyPrice - Math.max(0, lostExp * fitPrice);
    const payback = cap > 0 && saving > 0 ? (cap * cost) / saving : cap > 0 ? 99 : 0;
    const lcos = dod > 0 && cycles > 0 ? cost / (dod * cycles) : 0;
    sweep.push({
      cap, usable, selfSufficiency: selfSuff, selfConsumption: selfCons,
      annImport: sim.annImport, annExport: sim.annExport, saving, payback, lcos,
      mImport: sim.mImport,
    });
  }

  const kneeIdx = findKnee(sweep);
  return { sweep, kneeIdx, baseline, totalLoad, totalGen };
}
