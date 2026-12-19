import type { FitModuleParams, FitInverterParams, ModuleSpecs, InverterSpecs } from "./types";

/** Ported from pv-calculator.html's fitCustomModule/fitCustomInverter
 * (~7150-7214) — merges the POST /equipment/fit response (raw pvlib/CEC
 * single-diode or pvwatts params) with the friendly display fields entered
 * on the form, tagging the result `_custom` so it can be sent verbatim as
 * /simulate's module_json/inverter_json and persisted to /api/equipment/custom. */

export function buildFittedModule(form: FitModuleParams, fitParams: Record<string, unknown>): ModuleSpecs {
  const pmax = form.v_mp * form.i_mp;
  const etaPct = Number(((pmax / (form.area_m2 * 1000)) * 100).toFixed(2));
  const raw = {
    ...fitParams,
    type: "module",
    Pmax_W: Number(pmax.toFixed(1)),
    Vmp_V: form.v_mp,
    Imp_A: form.i_mp,
    Voc_V: form.v_oc,
    Isc_A: form.i_sc,
    eta_pct: etaPct,
    gamma_r: form.gamma_pmp,
    beta_oc: form.beta_voc,
    alpha_sc: form.alpha_sc,
    N_s: form.cells_in_series,
    Technology: form.celltype,
    area_m2: form.area_m2,
  };
  return { ...raw, name: "", type: "module", _custom: raw } as ModuleSpecs;
}

export function buildFittedInverter(form: FitInverterParams, fitParams: Record<string, unknown>, idcmaxA: number | null): InverterSpecs {
  const raw: Record<string, unknown> = {
    ...fitParams,
    type: "inverter",
    Paco_W: form.pac,
    Pdco_W: Number((form.pac / (form.eta_nom / 100)).toFixed(1)),
    Vdco_V: form.vdcmax,
    Pso_W: 0,
    eta_pct: form.eta_nom,
    Vdcmax_V: form.vdcmax,
    Mppt_low_V: 0,
    Mppt_high_V: 0,
  };
  if (idcmaxA != null && idcmaxA > 0) raw.Idcmax_A = idcmaxA;
  return { ...raw, name: "", type: "inverter", Idcmax_A: idcmaxA, _custom: raw } as InverterSpecs;
}

/** Reconstructs display specs from a saved /api/equipment/custom row's raw params. */
export function moduleSpecsFromRaw(name: string, raw: Record<string, unknown>): ModuleSpecs {
  return {
    type: "module",
    name,
    Pmax_W: Number(raw.Pmax_W ?? 0),
    Vmp_V: Number(raw.Vmp_V ?? 0),
    Imp_A: Number(raw.Imp_A ?? 0),
    Voc_V: Number(raw.Voc_V ?? 0),
    Isc_A: Number(raw.Isc_A ?? 0),
    eta_pct: Number(raw.eta_pct ?? 0),
    gamma_r: Number(raw.gamma_r ?? 0),
    beta_oc: Number(raw.beta_oc ?? 0),
    alpha_sc: Number(raw.alpha_sc ?? 0),
    N_s: Number(raw.N_s ?? 0),
    Technology: String(raw.Technology ?? "—"),
    area_m2: Number(raw.area_m2 ?? 0),
    _custom: raw,
  };
}

export function inverterSpecsFromRaw(name: string, raw: Record<string, unknown>): InverterSpecs {
  return {
    type: "inverter",
    name,
    Paco_W: Number(raw.Paco_W ?? 0),
    Pdco_W: Number(raw.Pdco_W ?? 0),
    Vdco_V: Number(raw.Vdco_V ?? 0),
    Pso_W: Number(raw.Pso_W ?? 0),
    eta_pct: Number(raw.eta_pct ?? 0),
    Vdcmax_V: Number(raw.Vdcmax_V ?? 0),
    Idcmax_A: raw.Idcmax_A != null ? Number(raw.Idcmax_A) : null,
    Mppt_low_V: Number(raw.Mppt_low_V ?? 0),
    Mppt_high_V: Number(raw.Mppt_high_V ?? 0),
    _custom: raw,
  };
}
