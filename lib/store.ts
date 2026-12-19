import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CalculateParams, CalculateResponse, ModuleSpecs, InverterSpecs, SimulateResponse } from "./types";
import { dropRatedCurrentCap } from "./equipmentFilters";
import { applyPreset, type BatteryChemistryKey } from "./battery";
import type { SystemType, ScaleTier } from "./capex";
import { capexPresetRates } from "./capex";
import { opexPresetRates } from "./opex";
import type { AcPhases } from "./systemHierarchy";
import type { PitchGoal } from "./rowShading";
import type { LatLng, LayoutOrientation, LayoutMode } from "./roofLayout";

export type Location = { lat: number; lon: number };

export type SystemConfig = Omit<CalculateParams, "lat" | "lon" | "rows">;

export const DEFAULT_CONFIG: SystemConfig = {
  peakpower: 5,
  loss: 14,
  pvtech: "crystSi",
  tracking: 0,
  azimuth: 0,
  tilt: 30,
  years: 1,
  fpv: false,
  fpv_dt: 5,
  rooftop: false,
  rooftop_dt: 3,
  usehorizon: true,
};

export type DesignerState = {
  module: ModuleSpecs | null;
  inverter: InverterSpecs | null;
  mps: number | null;
  tMinC: number;
  targetKwp: number;
  targetDcAc: number;
  strPerInv: number | null;
  /** Manual override for inverter count in the System Configuration card —
   * null means "auto" (ceil(totalStrings / strPerInv)). */
  nInverters: number | null;
  /** Grid voltage and phases, used only to show AC current. null = automatic. */
  acVolts: number | null;
  acPhases: AcPhases | null;
};

export const DEFAULT_DESIGNER: DesignerState = {
  module: null,
  inverter: null,
  mps: null,
  tMinC: -10,
  targetKwp: 5,
  targetDcAc: 1.1,
  strPerInv: null,
  nInverters: null,
  acVolts: null,
  acPhases: null,
};

/** Advanced tab's own orientation/system-type config — decoupled from the
 * Simple tab's `config` so tilt/azimuth/mounting/system type can differ
 * between the two, mirroring the old app's separate sim-tilt/sim-azimuth/etc. */
export type AdvConfigState = {
  tracking: 0 | 1 | 2;
  tilt: number;
  azimuth: number;
  fpv: boolean;
  fpv_dt: number;
  rooftop: boolean;
  rooftop_dt: number;
  usehorizon: boolean;
};

export const DEFAULT_ADV_CONFIG: AdvConfigState = {
  tracking: 0,
  tilt: 30,
  azimuth: 0,
  fpv: false,
  fpv_dt: 5,
  rooftop: false,
  rooftop_dt: 3,
  usehorizon: true,
};

export type LoadProfileMode = "preset" | "blocks" | "hourly";

export type LoadProfileState = {
  mode: LoadProfileMode;
  hourly: number[]; // 24 values, kW
  monthly: number[]; // 12 seasonal scale factors, default 1.0
  presetType: string;
  presetKwh: number;
  blocks: { start: number; end: number; kw: number }[];
};

export const DEFAULT_LOAD_PROFILE: LoadProfileState = {
  mode: "preset",
  hourly: applyPreset("residential", 20),
  monthly: Array(12).fill(1),
  presetType: "residential",
  presetKwh: 20,
  blocks: [
    { start: 7, end: 18, kw: 2.0 },
    { start: 18, end: 22, kw: 1.5 },
  ],
};

export type BatteryConfigState = {
  chemistry: BatteryChemistryKey;
  dod: number; // percent
  eta: number; // percent
  cycles: number;
  crate: number;
  cost: number; // $/kWh
  capMax: number; // kWh
  buyPrice: number; // $/kWh
  fitPrice: number; // $/kWh
  lifeYr: number;
  genSource: "simple" | "advanced";
};

export const DEFAULT_BATTERY_CONFIG: BatteryConfigState = {
  chemistry: "LFP",
  dod: 90,
  eta: 96,
  cycles: 4000,
  crate: 0.5,
  cost: 200,
  capMax: 20,
  buyPrice: 0.15,
  fitPrice: 0,
  lifeYr: 15,
  genSource: "simple",
};

export type FinSource = "simple-p50" | "simple-p90" | "advanced";

export type FinancialConfigState = {
  source: FinSource;
  cost: number;
  subsidy: number;
  tariff: number;
  escalationPct: number;
  degradationPct: number;
  discountPct: number;
  om: number; // $/kWp/yr
  lifeYears: number;
  fitPrice: number;
  useSelfConsumption: boolean;
};

export const DEFAULT_FINANCIAL_CONFIG: FinancialConfigState = {
  source: "simple-p50",
  cost: 5000,
  subsidy: 0,
  tariff: 0.15,
  escalationPct: 2,
  degradationPct: 0.5,
  discountPct: 6,
  om: 15,
  lifeYears: 25,
  fitPrice: 0,
  useSelfConsumption: false,
};

export type CapexConfigState = {
  type: SystemType;
  scale: ScaleTier;
  rates: Record<string, number>;
  fx: number;
};

export const DEFAULT_CAPEX_CONFIG: CapexConfigState = {
  type: "rooftop",
  scale: "small",
  rates: capexPresetRates("rooftop", "small"),
  fx: 1,
};

export type OpexConfigState = {
  scale: ScaleTier;
  rates: Record<string, number>;
  fx: number;
};

export const DEFAULT_OPEX_CONFIG: OpexConfigState = {
  scale: "small",
  rates: opexPresetRates("rooftop", "small"),
  fx: 1,
};

/** Orientation and mounting, shared in shape by the Simple and Advanced
 * configs. Azimuth follows PVGIS: 0 = south, −90 = east, +90 = west. */
export type Orientation = Pick<AdvConfigState, "tilt" | "azimuth" | "tracking" | "rooftop" | "fpv">;

/** Single point: yield and area needed. Polygon: yield and layout estimation. */
export type SiteMode = "point" | "polygon";

export type RoofType = "flat" | "pitched";

export type LayoutConfigState = {
  points: LatLng[];
  modLenM: number;
  modWidM: number;
  modWp: number;
  pitchM: number;
  setbackM: number;
  utilizationPct: number;
  orientation: LayoutOrientation;
  mode: LayoutMode;
  ewGapM: number;
  roofType: RoofType;
  /** What the row pitch optimizer aims for. */
  pitchGoal: PitchGoal;
  /** Annual shading loss allowed by the "limit" goal, percent. */
  shadeLimitPct: number;
};

export const DEFAULT_LAYOUT_CONFIG: LayoutConfigState = {
  points: [],
  modLenM: 1.722,
  modWidM: 1.038,
  modWp: 400,
  pitchM: 3.5,
  setbackM: 1.0,
  utilizationPct: 85,
  orientation: "portrait",
  mode: "standard",
  ewGapM: 0,
  roofType: "flat",
  pitchGoal: "limit",
  shadeLimitPct: 1,
};

/** The design behind an Advanced result, for the 3D system and I-V curve. */
export type ElectricalSnapshot = {
  module: ModuleSpecs;
  inverter: InverterSpecs;
  mps: number;
  strPerInv: number;
  nInv: number;
  acVolts: number | null;
  acPhases: AcPhases | null;
  fpvDt: number;
};

/** Layout inputs frozen when a calculation runs, so the 3D layout always
 * matches the results shown beside it. */
export type LayoutSnapshot = {
  layout: Omit<LayoutConfigState, "points">;
  orient: Orientation;
  latDeg: number;
  modules: number;
  /** Advanced results only. */
  electrical?: ElectricalSnapshot;
};

type SolarHarvestState = {
  siteMode: SiteMode;
  lastLayout: LayoutSnapshot | null;
  lastSimulateLayout: LayoutSnapshot | null;
  location: Location | null;
  config: SystemConfig;
  lastResult: CalculateResponse | null;
  designer: DesignerState;
  advConfig: AdvConfigState;
  lastSimulateResult: SimulateResponse | null;
  loadProfile: LoadProfileState;
  batteryConfig: BatteryConfigState;
  financialConfig: FinancialConfigState;
  capexConfig: CapexConfigState;
  opexConfig: OpexConfigState;
  layoutConfig: LayoutConfigState;
  setSiteMode: (siteMode: SiteMode) => void;
  setLocation: (location: Location) => void;
  setConfig: (config: SystemConfig) => void;
  setLastResult: (result: CalculateResponse | null, layout: LayoutSnapshot | null) => void;
  setDesigner: (designer: Partial<DesignerState>) => void;
  setAdvConfig: (config: Partial<AdvConfigState>) => void;
  setLastSimulateResult: (result: SimulateResponse | null, layout: LayoutSnapshot | null) => void;
  setLoadProfile: (loadProfile: Partial<LoadProfileState>) => void;
  setBatteryConfig: (config: Partial<BatteryConfigState>) => void;
  setFinancialConfig: (config: Partial<FinancialConfigState>) => void;
  setCapexConfig: (config: Partial<CapexConfigState>) => void;
  setOpexConfig: (config: Partial<OpexConfigState>) => void;
  setLayoutConfig: (config: Partial<LayoutConfigState>) => void;
};

export const useSolarHarvestStore = create<SolarHarvestState>()(
  persist(
    (set) => ({
      siteMode: "point",
      lastLayout: null,
      lastSimulateLayout: null,
      location: null,
      config: DEFAULT_CONFIG,
      lastResult: null,
      designer: DEFAULT_DESIGNER,
      advConfig: DEFAULT_ADV_CONFIG,
      lastSimulateResult: null,
      loadProfile: DEFAULT_LOAD_PROFILE,
      batteryConfig: DEFAULT_BATTERY_CONFIG,
      financialConfig: DEFAULT_FINANCIAL_CONFIG,
      capexConfig: DEFAULT_CAPEX_CONFIG,
      opexConfig: DEFAULT_OPEX_CONFIG,
      layoutConfig: DEFAULT_LAYOUT_CONFIG,
      setSiteMode: (siteMode) => set({ siteMode }),
      setLocation: (location) => set({ location }),
      setConfig: (config) => set({ config }),
      setLastResult: (lastResult, lastLayout) => set({ lastResult, lastLayout }),
      setDesigner: (partial) => set((s) => ({ designer: { ...s.designer, ...partial } })),
      setAdvConfig: (partial) => set((s) => ({ advConfig: { ...s.advConfig, ...partial } })),
      setLastSimulateResult: (lastSimulateResult, lastSimulateLayout) =>
        set({ lastSimulateResult, lastSimulateLayout }),
      setLoadProfile: (partial) => set((s) => ({ loadProfile: { ...s.loadProfile, ...partial } })),
      setBatteryConfig: (partial) => set((s) => ({ batteryConfig: { ...s.batteryConfig, ...partial } })),
      setFinancialConfig: (partial) => set((s) => ({ financialConfig: { ...s.financialConfig, ...partial } })),
      setCapexConfig: (partial) => set((s) => ({ capexConfig: { ...s.capexConfig, ...partial } })),
      setOpexConfig: (partial) => set((s) => ({ opexConfig: { ...s.opexConfig, ...partial } })),
      setLayoutConfig: (partial) => set((s) => ({ layoutConfig: { ...s.layoutConfig, ...partial } })),
    }),
    {
      name: "solarharvest",
      // The default merge is shallow, so a saved layoutConfig would hide
      // fields added in later versions. Merge it field by field instead.
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<SolarHarvestState>;
        return {
          ...currentState,
          ...persisted,
          designer: dropRatedCurrentCap({ ...currentState.designer, ...persisted.designer }),
          layoutConfig: { ...currentState.layoutConfig, ...persisted.layoutConfig },
        };
      },
    },
  ),
);
