import type { RowShadingParams } from "./rowShading";

export type PvTech = "crystSi" | "CIS" | "CdTe" | "Unknown";

/** Mirrors query params accepted by backend GET /calculate. */
export type CalculateParams = {
  lat: number;
  lon: number;
  peakpower: number;
  loss: number;
  pvtech: PvTech;
  /** 0 = fixed, 1 = single-axis tracking, 2 = dual-axis tracking */
  tracking: 0 | 1 | 2;
  azimuth: number;
  tilt: number;
  years: number;
  fpv: boolean;
  fpv_dt: number;
  rooftop: boolean;
  rooftop_dt: number;
  usehorizon: boolean;
  /** Present when a polygon layout defines the rows. */
  rows?: RowShadingParams;
};

export type MonthlyOut = {
  month: number;
  E_m: number;
  H_i_m?: number | null;
};

/** Hourly average generation profile: month number (1-12, as string keys) -> 24 hourly kW values. */
export type HourlyProfiles = Record<string, number[]>;

export type CalculateResponse = {
  outputs: {
    totals: {
      fixed: {
        E_y: number;
        E_d: number;
        "H(i)_y": number | null;
      };
    };
    monthly: {
      fixed: MonthlyOut[];
    };
  };
  p50: number;
  p75: number;
  p90: number;
  yearly: number[];
  n_years: number;
  hourly_profiles: HourlyProfiles;
  fpv: number;
  fpv_factor: number;
  rooftop: number;
  rooftop_dt: number;
  usehorizon: boolean;
  /** Annual output lost to row-to-row shading, already subtracted. */
  row_shading_loss_pct?: number;
  /** See lib/hourlyYear.ts. The latest year when several are used. Missing
   * from results saved by older versions. */
  hourly_kw?: number[];
};

export type ApiError = { error: string };

/** Mirrors backend GET /optimize. */
export type OptimizeParams = {
  lat: number;
  lon: number;
  peakpower: number;
  loss: number;
  pvtech: PvTech;
};

export type OptimizeResponse = {
  optimal_tilt: number;
  optimal_azimuth: number;
  annual_kwh_optimal: number;
};

/** Mirrors backend GET/POST /api/profiles/load. */
export type LPProfile = {
  id: string;
  name: string;
  savedAt: string;
  hourly: number[];
  monthly: number[];
};

export type SaveLPProfileParams = {
  id: string;
  name: string;
  savedAt: string;
  hourly: number[];
  monthly: number[];
};

/** Mirrors backend GET/POST /api/profiles/simple. */
export type SimProfile = {
  id: number;
  name: string;
  savedAt: string;
  monthly_kwh: number[];
  annual_kwh: number;
  params: Record<string, unknown>;
  hourly_profiles: HourlyProfiles;
};

export type SaveSimProfileParams = {
  name: string;
  savedAt: string;
  monthly_kwh: number[];
  annual_kwh: number;
  params: Record<string, unknown>;
  hourly_profiles: HourlyProfiles;
};

/** CEC single-diode values at 1000 W/m² and 25 °C. */
export type SdmParams = {
  a_ref: number;
  I_L_ref: number;
  I_o_ref: number;
  R_s: number;
  R_sh_ref: number;
  Adjust: number;
};

export type ModuleSpecs = {
  type: "module";
  name: string;
  Pmax_W: number;
  Vmp_V: number;
  Imp_A: number;
  Voc_V: number;
  Isc_A: number;
  eta_pct: number;
  gamma_r: number;
  beta_oc: number;
  alpha_sc: number;
  N_s: number;
  Technology: string;
  area_m2: number;
  /** CEC modules only, and missing from designs saved by older versions.
   * Custom modules hold the same values in `_custom`. */
  sdm?: SdmParams;
  /** Present only for custom (fitted) modules — raw pvlib/CEC single-diode
   * params from POST /equipment/fit, merged with the friendly fields above.
   * Sent verbatim as GET /simulate's `module_json` and persisted to
   * POST /api/equipment/custom. */
  _custom?: Record<string, unknown>;
};

export type InverterSpecs = {
  type: "inverter";
  name: string;
  Paco_W: number;
  Pdco_W: number;
  Vdco_V: number;
  Pso_W: number;
  eta_pct: number;
  /** Custom: datasheet maximum. CEC: top of the MPPT window, since the
   * library has no maximum input voltage. Lower than the real limit, so safe. */
  Vdcmax_V: number;
  /** Datasheet input current limit. Custom inverters only; null for CEC. */
  Idcmax_A: number | null;
  /** Rated DC current (Pdco / Vdco) of a CEC inverter. Not a limit. */
  Idc_rated_A?: number | null;
  Mppt_low_V: number;
  Mppt_high_V: number;
  /** Present only for custom inverters — raw pvwatts params from POST
   * /equipment/fit, merged with the friendly fields above. Sent verbatim as
   * GET /simulate's `inverter_json` and persisted to POST /api/equipment/custom. */
  _custom?: Record<string, unknown>;
};

export type EquipmentKind = "module" | "inverter";

export type EquipmentSearchResponse = { results: string[] };

/** Body of POST /equipment/recommend. `type` is what to look for; the other
 * component is the one already chosen. */
export type RecommendParams = {
  type: EquipmentKind;
  module?: Pick<ModuleSpecs, "Pmax_W" | "Vmp_V" | "Voc_V" | "Isc_A" | "beta_oc">;
  inverter?: Pick<InverterSpecs, "Paco_W" | "Vdcmax_V" | "Mppt_low_V" | "Mppt_high_V" | "Idcmax_A">;
  target_kwp: number;
  target_dcac: number;
  t_min: number;
  system_voltage: number;
  mppt_high_min: number;
  size_min: number;
  size_max: number;
  isc_max?: number;
};

export type Recommendation = {
  name: string;
  /** AC power of an inverter, or STC power of a module. */
  size_W: number;
  mps: number;
  strings_per_inv: number;
  n_inverters: number;
  dc_kwp: number;
  ac_kw: number;
  dc_ac: number;
  /** String Vmp stays above the MPPT minimum at a hot cell. */
  hot_ok: boolean;
  /** MPPT window reaches the guideline voltage class. */
  class_ok: boolean;
  /** Size is inside the guideline range. */
  in_range: boolean;
  /** Further matches merged into this one. */
  similar: number;
};

export type RecommendResponse = { kind: EquipmentKind; results: Recommendation[]; widened: boolean };

/** Mirrors query params accepted by backend GET /simulate. */
export type SimulateParams = {
  lat: number;
  lon: number;
  tilt: number;
  azimuth: number;
  tracking: 0 | 1 | 2;
  module: string;
  inverter: string;
  /** Raw pvlib/CEC params for a custom (fitted) module — sent as `module_json`,
   * takes precedence over `module` name lookup server-side. */
  moduleJson?: Record<string, unknown>;
  /** Raw pvwatts params for a custom inverter — sent as `inverter_json`,
   * takes precedence over `inverter` name lookup server-side. */
  inverterJson?: Record<string, unknown>;
  modules_per_string: number;
  strings: number;
  n_inverters: number;
  fpv: boolean;
  fpv_dt: number;
  rooftop: boolean;
  usehorizon: boolean;
  /** Present when a polygon layout defines the rows. */
  rows?: RowShadingParams;
};

/** Mirrors backend POST /equipment/fit body/response for a module. */
export type FitModuleParams = {
  type: "module";
  celltype: "monoSi" | "multiSi" | "polySi" | "cis" | "cigs" | "cdte" | "amorphous";
  v_mp: number;
  i_mp: number;
  v_oc: number;
  i_sc: number;
  alpha_sc: number;
  beta_voc: number;
  gamma_pmp: number;
  cells_in_series: number;
  area_m2: number;
};

/** Mirrors backend POST /equipment/fit body/response for an inverter (pvwatts model). */
export type FitInverterParams = {
  type: "inverter";
  pac: number;
  eta_nom: number;
  vdcmax: number;
};

export type FitResponse = { type: "module" | "inverter"; params: Record<string, unknown> };

/** Mirrors backend GET /api/equipment/custom. */
export type CustomEquipmentResponse = {
  modules: Record<string, Record<string, unknown>>;
  inverters: Record<string, Record<string, unknown>>;
};

/** Mirrors backend GET/POST /api/profiles/advanced. */
export type AdvProfile = {
  id: number;
  name: string;
  savedAt: string;
  monthly_kwh: number[];
  annual_kwh: number;
  hourly_profiles: HourlyProfiles;
  module: string;
  inverter: string;
};

export type SaveAdvProfileParams = {
  name: string;
  savedAt: string;
  monthly_kwh: number[];
  annual_kwh: number;
  hourly_profiles: HourlyProfiles;
  module: string;
  inverter: string;
};

/** Energy left after each stage, in kWh a year, from ideal to delivered.
 * Mirrors backend services/losses.py. */
export type LossStage = {
  id: "ideal" | "reflection" | "low_light" | "heat" | "inverter" | "clipping" | "row_shading";
  kwh: number;
};

/** Output sorted from the highest hour to the lowest, with and without the
 * inverter limit. */
export type DurationData = {
  hours: number[];
  actual_kw: number[];
  potential_kw: number[];
  limit_kw: number;
  clipped_hours: number;
  clipped_kwh: number;
};

export type SimulateResponse = {
  annual_kwh: number;
  daily_kwh: number;
  peak_kw: number;
  capacity_kwp: number;
  specific_yield: number;
  irr_y: number | null;
  monthly: number[];
  hourly_profiles: HourlyProfiles;
  module: string;
  inverter: string;
  n_inverters: number;
  fpv: number;
  fpv_dt: number;
  rooftop: number;
  usehorizon: boolean;
  /** Annual output lost to row-to-row shading, already subtracted. */
  row_shading_loss_pct?: number;
  /** See lib/hourlyYear.ts. This and the next two are missing from results
   * saved by older versions. */
  hourly_kw?: number[];
  losses?: LossStage[];
  duration?: DurationData;
};
