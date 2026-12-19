/**
 * Ratings at each level of the system: module, string, inverter, system.
 * Modules in series add voltage, strings in parallel add current, and
 * inverters in parallel add AC current and power. All at STC except cold Voc.
 */
import type { InverterSpecs, ModuleSpecs } from "./types";

export type AcPhases = 1 | 3;

export type AcSide = {
  volts: number;
  phases: AcPhases;
  /** The voltage is a guess: neither the user nor CEC gave one. */
  assumed: boolean;
};

/** CEC ends most inverter names with the AC voltage, e.g. "…_US_480__480V_".
 * It never gives the phases. Values the user entered win. */
export function acSide(inverter: InverterSpecs, volts: number | null, phases: AcPhases | null): AcSide {
  const fromName = inverter._custom ? null : /__(\d+)V_*$/.exec(inverter.name);
  const large = inverter.Paco_W > 12000;
  const known = volts || (fromName ? Number(fromName[1]) : 0);
  const v = known || (large ? 400 : 230);
  return { volts: v, phases: phases ?? (large || v >= 380 ? 3 : 1), assumed: !known };
}

export function acCurrent(powerW: number, { volts, phases }: Pick<AcSide, "volts" | "phases">): number {
  return powerW / (volts * (phases === 3 ? Math.sqrt(3) : 1));
}

type DcLevel = { modules: number; vmp: number; imp: number; vocCold: number; isc: number; dcW: number };
type AcLevel = { acA: number; acW: number };

export type SystemHierarchyData = {
  module: DcLevel;
  string: DcLevel;
  inverter: DcLevel & AcLevel;
  system: { modules: number; strings: number; dcW: number; dcAc: number } & AcLevel;
};

export function systemHierarchy(
  module: ModuleSpecs,
  inverter: InverterSpecs,
  counts: { mps: number; strPerInv: number; nInv: number },
  vocColdV: number,
  ac: AcSide,
): SystemHierarchyData {
  const { mps, strPerInv, nInv } = counts;
  const dc = (series: number, parallel: number): DcLevel => ({
    modules: series * parallel,
    vmp: series * module.Vmp_V,
    imp: parallel * module.Imp_A,
    vocCold: series * vocColdV,
    isc: parallel * module.Isc_A,
    dcW: series * parallel * module.Pmax_W,
  });
  const inv = dc(mps, strPerInv);
  const acW = nInv * inverter.Paco_W;
  return {
    module: dc(1, 1),
    string: dc(mps, 1),
    inverter: { ...inv, acA: acCurrent(inverter.Paco_W, ac), acW: inverter.Paco_W },
    system: {
      modules: inv.modules * nInv,
      strings: strPerInv * nInv,
      dcW: inv.dcW * nInv,
      dcAc: inv.dcW / inverter.Paco_W,
      acA: acCurrent(acW, ac),
      acW,
    },
  };
}

/** Which of `count` items to draw when only `max` fit: the first ones and the
 * last, with null marking the gap. */
export function drawnItems(count: number, max: number): (number | null)[] {
  const n = Math.max(0, Math.floor(count) || 0);
  if (n <= max) return Array.from({ length: n }, (_, i) => i + 1);
  return [...Array.from({ length: max - 2 }, (_, i) => i + 1), null, n];
}
