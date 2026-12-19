/**
 * Faithful port of the OPEX/O&M estimator from pv-calculator.html
 * (_opexBuild, _opexCalc — lines ~6825-7019). Unit costs in $/kWp/year.
 * Our own estimates: no published source is on record for them.
 */
import type { SystemType, ScaleTier } from "./capex";
import { CAPEX_SCALE_IDX } from "./capex";

export type OpexRowDef = { id: string; label: string; fixed?: boolean };
export type OpexDef = {
  scaleLabels: [string, string, string];
  rows: OpexRowDef[];
  presets: Record<string, [number, number, number]>;
};

export const OPEX_DEFS: Record<SystemType, OpexDef> = {
  rooftop: {
    scaleLabels: ["< 50 kWp", "50–500 kWp", "> 500 kWp"],
    rows: [
      { id: "maint", label: "Scheduled Maintenance & Inspection" },
      { id: "clean", label: "Module Cleaning" },
      { id: "inv_svc", label: "Inverter Maintenance" },
      { id: "insure", label: "Insurance", fixed: true },
      { id: "monitor", label: "Monitoring Subscription", fixed: true },
      { id: "inv_res", label: "Inverter Replacement Reserve" },
    ],
    presets: {
      maint: [5.0, 3.5, 2.5],
      clean: [2.0, 1.5, 1.0],
      inv_svc: [1.5, 1.0, 0.8],
      insure: [1.5, 1.2, 1.0],
      monitor: [0.5, 0.3, 0.2],
      inv_res: [2.5, 2.0, 1.5],
    },
  },
  ground: {
    scaleLabels: ["< 1 MWp", "1–10 MWp", "> 10 MWp"],
    rows: [
      { id: "maint", label: "Scheduled Maintenance & Inspection" },
      { id: "clean", label: "Module Cleaning" },
      { id: "veg", label: "Vegetation Management" },
      { id: "inv_svc", label: "Inverter / Combiner Maintenance" },
      { id: "insure", label: "Insurance", fixed: true },
      { id: "lease", label: "Land Lease (site-specific)", fixed: true },
      { id: "monitor", label: "Monitoring & SCADA", fixed: true },
      { id: "admin", label: "Asset Management & Admin", fixed: true },
      { id: "inv_res", label: "Inverter Replacement Reserve" },
    ],
    presets: {
      maint: [3.5, 2.2, 1.5],
      clean: [1.2, 0.8, 0.5],
      veg: [1.0, 0.7, 0.4],
      inv_svc: [1.2, 0.8, 0.5],
      insure: [1.2, 1.0, 0.8],
      lease: [1.5, 1.2, 0.8],
      monitor: [0.4, 0.3, 0.2],
      admin: [0.8, 0.5, 0.3],
      inv_res: [1.5, 1.2, 0.8],
    },
  },
  fpv: {
    scaleLabels: ["< 1 MWp", "1–10 MWp", "> 10 MWp"],
    rows: [
      { id: "maint", label: "Scheduled Maintenance (Marine Access)" },
      { id: "clean", label: "Module Cleaning" },
      { id: "pontoon", label: "Pontoon & Anchor Inspection" },
      { id: "inv_svc", label: "Inverter Maintenance" },
      { id: "insure", label: "Insurance (Marine)", fixed: true },
      { id: "water", label: "Water Body Usage Fee", fixed: true },
      { id: "monitor", label: "Monitoring & SCADA", fixed: true },
      { id: "admin", label: "Asset Management & Admin", fixed: true },
      { id: "inv_res", label: "Inverter Replacement Reserve" },
    ],
    presets: {
      maint: [5.0, 3.5, 2.5],
      clean: [1.5, 1.0, 0.8],
      pontoon: [2.5, 1.8, 1.2],
      inv_svc: [1.5, 1.0, 0.8],
      insure: [2.0, 1.5, 1.2],
      water: [1.0, 0.8, 0.5],
      monitor: [0.5, 0.3, 0.2],
      admin: [0.8, 0.6, 0.4],
      inv_res: [1.5, 1.2, 0.8],
    },
  },
};

export function opexPresetRates(type: SystemType, scale: ScaleTier): Record<string, number> {
  const def = OPEX_DEFS[type];
  const si = CAPEX_SCALE_IDX[scale];
  const rates: Record<string, number> = {};
  for (const row of def.rows) rates[row.id] = def.presets[row.id][si];
  return rates;
}

export type OpexLineResult = { id: string; label: string; fixed?: boolean; rate: number; cost: number };

export type OpexResult = {
  lines: OpexLineResult[];
  total: number;
  low: number;
  mid: number;
  high: number;
};

/** rates: $/kWp/yr per line item. kwp: system DC size. fx: currency multiplier. */
export function opexCalc(type: SystemType, kwp: number, rates: Record<string, number>, fx = 1): OpexResult {
  const def = OPEX_DEFS[type];
  const lines: OpexLineResult[] = def.rows.map((r) => {
    const rate = rates[r.id] ?? 0;
    return { id: r.id, label: r.label, fixed: r.fixed, rate, cost: rate * kwp };
  });
  const total = lines.reduce((a, l) => a + l.cost, 0);
  return { lines, total, low: total * 0.75 * fx, mid: total * fx, high: total * 1.25 * fx };
}
