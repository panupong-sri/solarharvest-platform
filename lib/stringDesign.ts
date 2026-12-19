/**
 * Faithful port of the String Designer math from pv-calculator.html
 * (updateStringDesigner, _refreshVoltageCheck, updateDesignerStrings,
 * _refreshInvSummary — lines ~8084-8340). Voltage-window and DC/AC sizing
 * math only; DOM rendering is replaced by typed return values.
 */

export function vocCold(voc: number, betaOc: number, tMinC: number): number {
  // betaOc is negative (V/°C) — Voc rises as temperature drops below 25°C STC.
  return voc + betaOc * (tMinC - 25);
}

/** Cell temperature for the hot end of the string voltage range. Matches
 * HOT_CELL_C in backend/app/services/equipment_match.py. */
export const HOT_CELL_C = 70;

/** Vmp at a hot cell. Uses the Voc coefficient, which is close to Vmp's. */
export function vmpHot(vmp: number, betaOc: number): number {
  return vmp + betaOc * (HOT_CELL_C - 25);
}

export type MpsBounds = {
  mpsMaxVoc: number;
  mpsMinMppt: number;
  mpsMaxMppt: number;
};

export function mpsBounds(
  vocColdV: number,
  vdcmax: number,
  vmp: number,
  mpptLow: number | null,
  mpptHigh: number | null
): MpsBounds {
  const hasMppt = !!(mpptLow && mpptHigh);
  const mpsMaxVoc = vocColdV > 0 ? Math.floor(vdcmax / vocColdV) : 30;
  const mpsMinMppt = hasMppt ? Math.ceil(mpptLow! / vmp) : 1;
  const mpsMaxMppt = hasMppt ? Math.floor(mpptHigh! / vmp) : mpsMaxVoc;
  return { mpsMaxVoc, mpsMinMppt, mpsMaxMppt };
}

/** Picks a sensible default MPS the same way the original tool did when none is chosen yet. */
export function defaultMps(bounds: MpsBounds, hasMppt: boolean): number {
  const { mpsMaxVoc, mpsMinMppt, mpsMaxMppt } = bounds;
  let mps = hasMppt
    ? Math.round((mpsMinMppt + Math.min(mpsMaxMppt, mpsMaxVoc)) / 2)
    : Math.max(1, Math.floor(mpsMaxVoc * 0.75));
  mps = Math.max(1, Math.min(mpsMaxVoc, mps));
  return mps;
}

export type VoltageCheckLine = {
  ok: boolean | null;
  message: string;
};

export type VoltageCheck = {
  vstr: number;
  vstrOc: number;
  vmpLine: VoltageCheckLine;
  vocLine: VoltageCheckLine;
};

export function voltageCheck(
  mps: number,
  vmp: number,
  vocColdV: number,
  vdcmax: number,
  mpptLow: number | null,
  mpptHigh: number | null,
  limitLabel = "Vdcmax"
): VoltageCheck {
  const hasMppt = !!(mpptLow && mpptHigh);
  const vstr = mps * vmp;
  const vstrOc = mps * vocColdV;
  const inMppt = hasMppt ? vstr >= mpptLow! && vstr <= mpptHigh! : null;
  const vocSafe = vstrOc <= vdcmax;

  return {
    vstr,
    vstrOc,
    vmpLine: hasMppt
      ? { ok: inMppt, message: `${inMppt ? "within" : "outside"} MPPT ${mpptLow}–${mpptHigh} V` }
      : { ok: null, message: "MPPT range not specified" },
    vocLine: { ok: vocSafe, message: `${vocSafe ? "below" : "EXCEEDS"} ${limitLabel} ${vdcmax} V` },
  };
}

export type StringCount = { totalStrings: number; actualKwp: number };

export function stringCount(targetKwp: number, mps: number, pmaxW: number): StringCount {
  const totalStrings = Math.max(1, Math.round((targetKwp * 1000) / (mps * pmaxW)));
  const actualKwp = (mps * totalStrings * pmaxW) / 1000;
  return { totalStrings, actualKwp };
}

export type InverterSizing = { strPerInv: number; nInv: number };

/** Auto-sizes strings-per-inverter and inverter count from a target DC/AC ratio, capped by Idcmax. */
export function autoInverterSizing(
  paco: number,
  targetRatio: number,
  mps: number,
  pmaxW: number,
  totalStrings: number,
  idcmax: number | null,
  isc: number | null
): InverterSizing {
  let strPerInv = Math.max(1, Math.floor((paco * targetRatio) / (mps * pmaxW)));
  if (idcmax && isc && isc > 0) {
    const maxByIsc = Math.floor(idcmax / isc);
    if (strPerInv > maxByIsc) strPerInv = Math.max(1, maxByIsc);
  }
  const nInv = Math.ceil(totalStrings / strPerInv);
  return { strPerInv, nInv };
}

export type DcAcStatus = "undersized" | "good" | "moderate-clipping" | "heavy-clipping";

export type DcAcCheck = { ratio: number; status: DcAcStatus; message: string };

export function dcAcCheck(mps: number, strPerInv: number, pmaxW: number, paco: number): DcAcCheck {
  const ratio = (mps * strPerInv * pmaxW) / paco;
  let status: DcAcStatus;
  let message: string;
  if (ratio < 0.8) {
    status = "undersized";
    message = `${ratio.toFixed(2)}× — undersized (< 0.8×)`;
  } else if (ratio <= 1.3) {
    status = "good";
    message = `${ratio.toFixed(2)}× — good DC/AC ratio`;
  } else if (ratio <= 1.5) {
    status = "moderate-clipping";
    message = `${ratio.toFixed(2)}× — moderate clipping above ${(paco / 1000).toFixed(1)} kW AC`;
  } else {
    status = "heavy-clipping";
    message = `${ratio.toFixed(2)}× — heavy clipping, reduce strings or ratio`;
  }
  return { ratio, status, message };
}

export type IdcmaxCheck = { totalIsc: number; ok: boolean } | null;

/** Idcmax is the whole-inverter DC current limit, not per-channel. */
export function idcmaxCheck(strPerInv: number, isc: number | null, idcmax: number | null): IdcmaxCheck {
  if (!isc || !idcmax) return null;
  const totalIsc = strPerInv * isc;
  return { totalIsc, ok: totalIsc <= idcmax };
}

/** Was the auto-calc capped by Idcmax below the user's target ratio? */
export function wasIdcmaxBinding(
  paco: number,
  targetRatio: number,
  mps: number,
  pmaxW: number,
  idcmax: number | null,
  isc: number | null
): { binding: boolean; maxAchievableRatio: number | null } {
  const strByRatio = paco > 0 ? Math.floor((paco * targetRatio) / (mps * pmaxW)) : null;
  const maxByIsc = isc && idcmax && isc > 0 ? Math.floor(idcmax / isc) : null;
  const binding = maxByIsc !== null && strByRatio !== null && strByRatio > maxByIsc;
  const maxAchievableRatio = maxByIsc !== null ? (mps * maxByIsc * pmaxW) / paco : null;
  return { binding, maxAchievableRatio };
}
