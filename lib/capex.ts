/**
 * Faithful port of the CAPEX estimator from pv-calculator.html
 * (_capexBuild, _capexCalc — lines ~6589-6816).
 */

export type SystemType = "rooftop" | "ground" | "fpv";
export type ScaleTier = "small" | "medium" | "large";

export const CAPEX_SCALE_IDX: Record<ScaleTier, number> = { small: 0, medium: 1, large: 2 };

export type CapexRowDef = { id: string; label: string };
export type CapexDef = {
  scaleLabels: [string, string, string];
  rows: CapexRowDef[];
  presets: Record<string, [number, number, number]>;
};

export const CAPEX_DEFS: Record<SystemType, CapexDef> = {
  rooftop: {
    scaleLabels: ["< 50 kWp", "50–500 kWp", "> 500 kWp"],
    rows: [
      { id: "modules", label: "PV Modules" },
      { id: "inverter", label: "Inverter(s) — String" },
      { id: "racking", label: "Roof Mounting & Racking" },
      { id: "bos", label: "BOS — Cables & AC Protection" },
      { id: "labour", label: "Installation & Labour" },
    ],
    presets: {
      modules: [0.32, 0.26, 0.21],
      inverter: [0.12, 0.09, 0.07],
      racking: [0.08, 0.07, 0.05],
      bos: [0.07, 0.05, 0.04],
      labour: [0.25, 0.16, 0.1],
      epc_pct: [10, 8, 7],
      cont_pct: [5, 5, 5],
    },
  },
  ground: {
    scaleLabels: ["< 1 MWp", "1–10 MWp", "> 10 MWp"],
    rows: [
      { id: "modules", label: "PV Modules" },
      { id: "inverter", label: "Inverter(s) — Central / String" },
      { id: "racking", label: "Fixed Tilt Racking" },
      { id: "civil", label: "Civil & Earthworks" },
      { id: "mv", label: "MV Cables & Switchgear" },
      { id: "grid", label: "Grid Connection & Transformer" },
      { id: "labour", label: "Installation & Labour" },
    ],
    presets: {
      modules: [0.28, 0.23, 0.18],
      inverter: [0.09, 0.07, 0.05],
      racking: [0.1, 0.08, 0.06],
      civil: [0.08, 0.06, 0.04],
      mv: [0.07, 0.06, 0.04],
      grid: [0.06, 0.04, 0.03],
      labour: [0.14, 0.09, 0.06],
      epc_pct: [10, 8, 7],
      cont_pct: [5, 5, 5],
    },
  },
  fpv: {
    scaleLabels: ["< 1 MWp", "1–10 MWp", "> 10 MWp"],
    rows: [
      { id: "modules", label: "PV Modules" },
      { id: "inverter", label: "Inverter(s) — String" },
      { id: "pontoon", label: "Floating Platform / Pontoons" },
      { id: "anchor", label: "Anchoring & Mooring System" },
      { id: "cable", label: "Submersible / Marine Cables" },
      { id: "bos", label: "BOS — Protection & Switchgear" },
      { id: "shore", label: "Shore Landing & Grid Connection" },
      { id: "labour", label: "Marine Installation & Labour" },
    ],
    presets: {
      modules: [0.3, 0.25, 0.2],
      inverter: [0.11, 0.08, 0.06],
      pontoon: [0.25, 0.18, 0.13],
      anchor: [0.09, 0.07, 0.05],
      cable: [0.1, 0.08, 0.06],
      bos: [0.07, 0.05, 0.04],
      shore: [0.06, 0.04, 0.03],
      labour: [0.22, 0.15, 0.1],
      epc_pct: [12, 10, 8],
      cont_pct: [8, 6, 5],
    },
  },
};

export function capexPresetRates(type: SystemType, scale: ScaleTier): Record<string, number> {
  const def = CAPEX_DEFS[type];
  const si = CAPEX_SCALE_IDX[scale];
  const rates: Record<string, number> = {};
  for (const row of def.rows) rates[row.id] = def.presets[row.id][si];
  rates.epc_pct = def.presets.epc_pct[si];
  rates.cont_pct = def.presets.cont_pct[si];
  return rates;
}

export type CapexLineResult = { id: string; label: string; rate: number; cost: number };

export type CapexResult = {
  lines: CapexLineResult[];
  subtotal: number;
  epcCost: number;
  contCost: number;
  total: number;
  low: number;
  mid: number;
  high: number;
};

/** rates: $/Wp per line item, plus epc_pct/cont_pct in percent. kwp: system DC size. fx: currency multiplier. */
export function capexCalc(type: SystemType, kwp: number, rates: Record<string, number>, fx = 1): CapexResult {
  const def = CAPEX_DEFS[type];
  const wp = kwp * 1000;

  const lines: CapexLineResult[] = def.rows.map((r) => {
    const rate = rates[r.id] ?? 0;
    return { id: r.id, label: r.label, rate, cost: rate * wp };
  });
  const subtotal = lines.reduce((a, l) => a + l.cost, 0);

  const epcPct = Math.min(Math.max(rates.epc_pct ?? 0, 0), 50);
  const contPct = Math.min(Math.max(rates.cont_pct ?? 0, 0), 30);
  const epcCost = (subtotal * epcPct) / 100;
  const contCost = ((subtotal + epcCost) * contPct) / 100;
  const total = subtotal + epcCost + contCost;

  return {
    lines,
    subtotal,
    epcCost,
    contCost,
    total,
    low: total * 0.7 * fx,
    mid: total * fx,
    high: total * 1.3 * fx,
  };
}
