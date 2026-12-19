/**
 * Filter signals the Project Setup advisor pushes to the module and inverter
 * search boxes, plus a fix-up for designs saved by older versions.
 */

import type { InverterSpecs, ModuleSpecs } from "./types";

export type ModuleFilterSignal = {
  stcMin?: number;
  stcMax?: number;
  iscMax?: number;
  note: string;
  nonce: number;
};

export type InverterFilterSignal = {
  pacoMin?: number;
  pacoMax?: number;
  mpptHighMin?: number;
  note: string;
  nonce: number;
};

/** Designs saved by older versions hold a CEC inverter's rated current as
 * Idcmax_A, which capped the string count. Move it to Idc_rated_A, and reset
 * a saved string count that was sitting at that false cap. */
export function dropRatedCurrentCap<
  T extends {
    module: ModuleSpecs | null;
    inverter: InverterSpecs | null;
    strPerInv: number | null;
    nInverters: number | null;
  },
>(designer: T): T {
  const { module, inverter } = designer;
  if (!inverter || inverter._custom || inverter.Idcmax_A == null) return designer;
  const rated = inverter.Idcmax_A;
  const falseCap = module && module.Isc_A > 0 ? Math.max(1, Math.floor(rated / module.Isc_A)) : null;
  const wasCapped = designer.strPerInv !== null && designer.strPerInv === falseCap;
  return {
    ...designer,
    inverter: { ...inverter, Idcmax_A: null, Idc_rated_A: rated },
    ...(wasCapped ? { strPerInv: null, nInverters: null } : {}),
  };
}
