import { create } from "zustand";
import type { Setup } from "./engine";
import { defaultCosts, type Costs } from "./lcoe";
import type { Layer } from "./maps";

type Conditions = Omit<Setup, "tilt" | "azimuth">;

type AtlasState = {
  place: string;
  conditions: Conditions;
  /** Chosen panel angle, or null to follow the best one for the place. */
  angle: { tilt: number; azimuth: number } | null;
  /** Design that others are compared with, or null for the best fixed farm. */
  baseline: Setup | null;
  /** 0-based day of the year and local hour, shared by every chart. */
  day: number;
  hour: number;
  playing: "day" | "year" | null;
  /** What both maps show. */
  layer: Layer;
  /** Use each country's own financing cost in the LCOE. */
  financed: boolean;
  costs: Costs;
  /** Place under the pointer in any chart that lists places. */
  hoverPlace: string | null;
  setPlace: (place: string) => void;
  setConditions: (patch: Partial<Conditions>) => void;
  setAngle: (angle: AtlasState["angle"]) => void;
  setBaseline: (baseline: Setup | null) => void;
  setTime: (patch: { day?: number; hour?: number }) => void;
  setPlaying: (playing: AtlasState["playing"]) => void;
  setLayer: (layer: Layer) => void;
  setFinanced: (financed: boolean) => void;
  setCosts: (patch: Partial<Costs>) => void;
  resetCosts: () => void;
  setHoverPlace: (place: string | null) => void;
};

/** Same starting discount rate and lifetime as the Financial tab. */
const FINANCE = { rate: 6, life: 25 };

/** Shared by every Atlas chart. Kept in memory only, apart from the saved
 * design in lib/store.ts. */
export const useAtlasStore = create<AtlasState>()((set) => ({
  place: "bangkok",
  conditions: { type: "farm", arrangement: "fixed", cooling: 5, loss: 14, albedo: 0.2 },
  angle: null,
  baseline: null,
  day: 79,
  hour: 10,
  playing: null,
  layer: "cf",
  financed: false,
  costs: { ...defaultCosts("farm"), ...FINANCE },
  hoverPlace: null,
  // A good angle or baseline in one place means little in another.
  setPlace: (place) => set({ place, angle: null, baseline: null }),
  setConditions: (patch) =>
    set((s) => {
      const conditions = { ...s.conditions, ...patch };
      // Trackers don't fit on a roof.
      if (conditions.type === "rooftop" && (conditions.arrangement === "single" || conditions.arrangement === "dual")) {
        conditions.arrangement = "fixed";
      }
      const moved = conditions.arrangement !== s.conditions.arrangement;
      const type = conditions.type;
      return {
        conditions,
        angle: moved ? null : s.angle,
        // Each solar type has its own build and running costs.
        costs: type === s.conditions.type ? s.costs : { ...s.costs, ...defaultCosts(type) },
      };
    }),
  setAngle: (angle) => set({ angle }),
  setBaseline: (baseline) => set({ baseline }),
  setTime: (patch) => set({ ...patch, playing: null }),
  setPlaying: (playing) => set({ playing }),
  setLayer: (layer) => set({ layer }),
  setFinanced: (financed) => set({ financed }),
  setHoverPlace: (hoverPlace) => set({ hoverPlace }),
  setCosts: (patch) => set((s) => ({ costs: { ...s.costs, ...patch } })),
  resetCosts: () => set((s) => ({ costs: { ...defaultCosts(s.conditions.type), ...FINANCE } })),
}));
