/**
 * Faithful port of the financial cashflow model from pv-calculator.html
 * (calculateFinancial, calcIRR, _computeSelfConsumption —
 * lines ~6311-6578). Correctness-critical: this produces the NPV/IRR/LCOE
 * numbers shown to users and must match the original, except for payback:
 * the original added the part-year with the wrong sign, so it came out short.
 */
import type { HourlyProfiles } from "./types";
import { LP_MONTH_DAYS } from "./battery";

/** Newton-Raphson IRR solver — identical iteration/tolerance to the original. */
export function calcIRR(cashflows: number[]): number | null {
  let r = 0.1;
  for (let i = 0; i < 200; i++) {
    let f = 0;
    let df = 0;
    for (let t = 0; t < cashflows.length; t++) {
      const dv = Math.pow(1 + r, t);
      f += cashflows[t] / dv;
      df -= (t * cashflows[t]) / (dv * (1 + r));
    }
    if (Math.abs(df) < 1e-10) break; // singular derivative — stop iteration
    const dr = f / df;
    r -= dr;
    if (Math.abs(dr) < 1e-8) break;
  }
  return isFinite(r) && r > -1 ? r : null;
}

export type SelfConsumption = {
  annual_sc: number;
  annual_load: number;
  annual_export: number;
  monthly_sc: number[];
  monthly_load: number[];
  monthly_export: number[];
  monthly_gen: number[];
};

/** Direct (no-battery) self-consumption: min(generation, load) each hour, expanded across the year. */
export function computeSelfConsumption(
  hourlyProfiles: HourlyProfiles,
  lpHourly: number[],
  lpMonthly: number[]
): SelfConsumption {
  let annual_sc = 0;
  let annual_load = 0;
  let annual_export = 0;
  const monthly_sc: number[] = [];
  const monthly_load: number[] = [];
  const monthly_export: number[] = [];
  const monthly_gen: number[] = [];

  for (let mi = 0; mi < 12; mi++) {
    const genH = hourlyProfiles[String(mi + 1)] ?? Array(24).fill(0);
    const scale = lpMonthly[mi] ?? 1.0;
    const days = LP_MONTH_DAYS[mi];
    let sc_d = 0;
    let load_d = 0;
    let exp_d = 0;
    let gen_d = 0;
    for (let h = 0; h < 24; h++) {
      const g = genH[h] || 0;
      const l = (lpHourly[h] || 0) * scale;
      sc_d += Math.min(g, l);
      load_d += l;
      exp_d += Math.max(0, g - l);
      gen_d += g;
    }
    monthly_sc.push(Number((sc_d * days).toFixed(1)));
    monthly_load.push(Number((load_d * days).toFixed(1)));
    monthly_export.push(Number((exp_d * days).toFixed(1)));
    monthly_gen.push(Number((gen_d * days).toFixed(1)));
    annual_sc += sc_d * days;
    annual_load += load_d * days;
    annual_export += exp_d * days;
  }

  return { annual_sc, annual_load, annual_export, monthly_sc, monthly_load, monthly_export, monthly_gen };
}

export type FinancialInputs = {
  baseKwh: number;
  peakpower: number;
  cost: number;
  subsidy: number;
  tariff: number;
  escalationPct: number;
  degradationPct: number;
  discountPct: number;
  om: number; // $/kWp/yr
  lifeYears: number;
  /** If a load profile + hourly generation are both available, revenue splits
   * into self-consumed (at buy tariff) + exported (at feed-in tariff). */
  selfConsumption?: { scFrac: number; expFrac: number; fitRate: number };
};

export type FinancialRow = {
  year: number;
  gen: number;
  rate: number;
  rev: number;
  om: number;
  net: number;
  cum: number;
};

export type FinancialResult = {
  rows: FinancialRow[];
  cashflows: number[];
  npv: number;
  irr: number | null;
  lcoe: number | null;
  payback: number | null;
};

export function calculateFinancial(inputs: FinancialInputs): FinancialResult {
  const { baseKwh, peakpower, cost, subsidy, tariff, om, lifeYears, selfConsumption: sc } = inputs;
  const escalation = inputs.escalationPct / 100;
  const degrad = inputs.degradationPct / 100;
  const discount = inputs.discountPct / 100;
  const netCost = cost - subsidy;

  const cashflows: number[] = [-netCost];
  const rows: FinancialRow[] = [];
  let cum = -netCost;
  let payback: number | null = null;

  for (let y = 1; y <= lifeYears; y++) {
    const gen = baseKwh * Math.pow(1 - degrad, y - 1);
    const rate = tariff * Math.pow(1 + escalation, y - 1);
    const rev = sc ? gen * sc.scFrac * rate + gen * sc.expFrac * sc.fitRate : gen * rate;
    const omY = om * peakpower * Math.pow(1.025, y - 1);
    const net = rev - omY;
    const before = cum;
    cum += net;
    cashflows.push(net);
    // Full years passed, plus the part of this year needed to clear the rest.
    if (payback === null && cum >= 0) payback = before < 0 ? y - 1 - before / net : 0;
    rows.push({ year: y, gen, rate, rev, om: omY, net, cum });
  }

  const npv = cashflows.reduce((a, cf, t) => a + cf / Math.pow(1 + discount, t), 0);
  const irr = calcIRR(cashflows);
  const pvG = rows.reduce((a, r, i) => a + r.gen / Math.pow(1 + discount, i + 1), 0);
  const pvC = netCost + rows.reduce((a, r, i) => a + r.om / Math.pow(1 + discount, i + 1), 0);
  const lcoe = pvG > 0 ? pvC / pvG : null;

  return { rows, cashflows, npv, irr, lcoe, payback };
}
