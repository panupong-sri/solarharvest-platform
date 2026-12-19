/**
 * Live I-V curve of one inverter's DC input, and where its MPPT settles.
 * Same equations as the backend simulation (pvlib `calcparams_cec`, the
 * single-diode model and SAPM cell temperature), run in the browser so the
 * curve can follow the time-of-day animation.
 */
import type { InverterSpecs, ModuleSpecs, SdmParams } from "./types";

/** Reads the single-diode values of a CEC or custom (fitted) module. */
export function moduleSdm(module: ModuleSpecs): SdmParams | null {
  const src = (module.sdm ?? module._custom ?? {}) as Record<string, unknown>;
  const read = (key: keyof SdmParams) => (src[key] == null ? NaN : Number(src[key]));
  const sdm: SdmParams = {
    a_ref: read("a_ref"),
    I_L_ref: read("I_L_ref"),
    I_o_ref: read("I_o_ref"),
    R_s: read("R_s"),
    R_sh_ref: read("R_sh_ref"),
    Adjust: read("Adjust"),
  };
  const usable =
    Object.values(sdm).every(Number.isFinite) &&
    sdm.a_ref > 0 &&
    sdm.I_L_ref > 0 &&
    sdm.I_o_ref > 0 &&
    sdm.R_s >= 0 &&
    sdm.R_sh_ref > 0;
  return usable ? sdm : null;
}

const T_REF_K = 298.15;
const BOLTZMANN_EV = 8.617333262e-5;
const EG_REF = 1.121;
const DEG_DT = -0.0002677;

export type DiodeParams = { iL: number; i0: number; rs: number; rsh: number; a: number };

/** pvlib `calcparams_cec`: the five diode values at this light and temperature. */
export function diodeParams(sdm: SdmParams, alphaSc: number, poaWm2: number, cellC: number): DiodeParams {
  const tK = cellC + 273.15;
  const alpha = alphaSc * (1 - sdm.Adjust / 100);
  const eg = EG_REF * (1 + DEG_DT * (tK - T_REF_K));
  return {
    iL: (poaWm2 / 1000) * (sdm.I_L_ref + alpha * (tK - T_REF_K)),
    i0:
      sdm.I_o_ref *
      Math.pow(tK / T_REF_K, 3) *
      Math.exp(EG_REF / (BOLTZMANN_EV * T_REF_K) - eg / (BOLTZMANN_EV * tK)),
    rs: sdm.R_s,
    rsh: sdm.R_sh_ref * (1000 / poaWm2),
    a: (sdm.a_ref * tK) / T_REF_K,
  };
}

/** Root of a function that rises from lo to hi. */
function bisect(f: (x: number) => number, lo: number, hi: number): number {
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const diodeCurrent = (p: DiodeParams, vd: number) => p.iL - p.i0 * Math.expm1(vd / p.a) - vd / p.rsh;

export function openCircuitV(p: DiodeParams): number {
  return bisect((vd) => -diodeCurrent(p, vd), 0, p.a * Math.log(p.iL / p.i0 + 1));
}

/** Module current at a terminal voltage, never below zero. */
export function moduleCurrent(p: DiodeParams, v: number): number {
  const vd = bisect((x) => x - diodeCurrent(p, x) * p.rs - v, v, v + p.iL * p.rs);
  return Math.max(0, diodeCurrent(p, vd));
}

export const AIR_TEMP_C = 25;
export const WIND_MS = 1;

/** SAPM cell temperature with the mounting coefficients /simulate uses. */
export function cellTempC(poaWm2: number, airC: number, closeMount: boolean): number {
  const { a, b, dT } = closeMount ? { a: -2.98, b: -0.0471, dT: 1 } : { a: -3.47, b: -0.0594, dT: 3 };
  return airC + poaWm2 * Math.exp(a + b * WIND_MS) + (poaWm2 / 1000) * dT;
}

/** Strings that see the same light. E-W layouts have two groups, and half the
 * strings may be fractional when an inverter has an odd number of them. */
export type StringGroup = { poaWm2: number; cellC: number; strings: number };

export type IvPoint = { v: number; i: number };
export type IvCurve = { points: IvPoint[]; voc: number; isc: number; mpp: IvPoint; currentAt: (v: number) => number };

/** Below this the light is too weak for a meaningful curve. */
const MIN_POA_WM2 = 1;
const CURVE_POINTS = 70;

export function inverterInputCurve(module: ModuleSpecs, sdm: SdmParams, mps: number, groups: StringGroup[]): IvCurve | null {
  const lit = groups
    .filter((g) => g.poaWm2 >= MIN_POA_WM2 && g.strings > 0)
    .map((g) => {
      const p = diodeParams(sdm, module.alpha_sc, g.poaWm2, g.cellC);
      return { p, strings: g.strings, voc: openCircuitV(p) };
    });
  if (lit.length === 0 || !(mps > 0)) return null;

  const voc = mps * Math.max(...lit.map((g) => g.voc));
  const currentAt = (v: number) =>
    lit.reduce((sum, g) => sum + (v / mps >= g.voc ? 0 : g.strings * moduleCurrent(g.p, v / mps)), 0);

  // Closer together towards Voc, where the curve bends.
  const points = Array.from({ length: CURVE_POINTS + 1 }, (_, k) => {
    const v = voc * (1 - Math.pow(1 - k / CURVE_POINTS, 1.8));
    return { v, i: currentAt(v) };
  });

  // Refine the best sampled point between its neighbours.
  let best = 0;
  points.forEach((p, k) => {
    if (p.v * p.i > points[best].v * points[best].i) best = k;
  });
  let lo = points[Math.max(0, best - 1)].v;
  let hi = points[Math.min(CURVE_POINTS, best + 1)].v;
  for (let k = 0; k < 40; k++) {
    const a = lo + (hi - lo) / 3;
    const b = hi - (hi - lo) / 3;
    if (a * currentAt(a) < b * currentAt(b)) lo = a;
    else hi = b;
  }
  const vmp = (lo + hi) / 2;
  return { points, voc, isc: points[0].i, mpp: { v: vmp, i: currentAt(vmp) }, currentAt };
}

export type OperatingStatus = "mppt" | "window" | "clipping" | "off";

export type OperatingPoint = {
  status: OperatingStatus;
  v: number;
  i: number;
  dcW: number;
  acW: number;
  /** Load resistance the inverter presents, V / I. null when it draws nothing. */
  rOhm: number | null;
};

/** Where the inverter holds the array on its curve. */
export function operatingPoint(curve: IvCurve | null, inverter: InverterSpecs): OperatingPoint {
  if (!curve) return { status: "off", v: 0, i: 0, dcW: 0, acW: 0, rOhm: null };
  const off: OperatingPoint = { status: "off", v: curve.voc, i: 0, dcW: 0, acW: 0, rOhm: null };

  // Custom inverters have no MPPT window.
  const low = inverter.Mppt_low_V || 0;
  const high = inverter.Mppt_high_V || Infinity;
  if (curve.voc <= low) return off;

  let v = Math.min(high, Math.max(low, curve.mpp.v));
  let status: OperatingStatus = v === curve.mpp.v ? "mppt" : "window";
  let i = curve.currentAt(v);
  if (v * i <= Math.max(1, inverter.Pso_W || 0)) return off;

  if (inverter.Pdco_W > 0 && v * i > inverter.Pdco_W) {
    // Too much power: move up the voltage side until the input is at its rating.
    v = bisect((x) => inverter.Pdco_W - x * curve.currentAt(x), Math.max(v, curve.mpp.v), curve.voc);
    i = curve.currentAt(v);
    status = "clipping";
  }
  const dcW = v * i;
  const eta = inverter.Pdco_W > 0 ? inverter.Paco_W / inverter.Pdco_W : 1;
  return { status, v, i, dcW, acW: Math.min(inverter.Paco_W, dcW * eta), rOhm: v / i };
}
