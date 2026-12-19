import { capexCalc, capexPresetRates, type SystemType } from "../capex";
import { opexCalc, opexPresetRates } from "../opex";
import type { SolarType } from "./engine";

/** Cost side of the Atlas maps. Same formula as calculateFinancial in
 * lib/financial.ts, split so one number per country covers every map cell. */

export type Costs = {
  /** Build cost, $/Wp. */
  capex: number;
  /** Yearly running cost, $/kWp. */
  om: number;
  /** Discount rate, %. */
  rate: number;
  life: number;
};

export const DEGRADATION = 0.005;
/** Yearly rise in running costs, fixed in calculateFinancial too. */
export const OM_GROWTH = 0.025;

const SYSTEM: Record<SolarType, SystemType> = { farm: "ground", floating: "fpv", rooftop: "rooftop" };

/** The app's own cost estimates for large projects. */
export function defaultCosts(type: SolarType): Pick<Costs, "capex" | "om"> {
  const system = SYSTEM[type];
  return {
    capex: capexCalc(system, 1, capexPresetRates(system, "large")).total / 1000,
    om: opexCalc(system, 1, opexPresetRates(system, "large")).total,
  };
}

/** US cents × first-year kWh/kWp: divide by a cell's yearly output to get its
 * LCOE in cents per kWh. `extra` is added to the discount rate, in points. */
export function costFactor({ capex, om, rate, life }: Costs, extra = 0): number {
  const r = (rate + extra) / 100;
  let cost = capex * 1000;
  let energy = 0;
  for (let y = 1; y <= life; y++) {
    const worth = 1 / Math.pow(1 + r, y);
    cost += om * Math.pow(1 + OM_GROWTH, y - 1) * worth;
    energy += Math.pow(1 - DEGRADATION, y - 1) * worth;
  }
  return (cost / energy) * 100;
}
