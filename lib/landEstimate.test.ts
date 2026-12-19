import { describe, expect, it } from "vitest";
import { estimateLand, layoutPatchForModule } from "./landEstimate";
import { computeSitePlan } from "./sitePlan";
import { DEFAULT_LAYOUT_CONFIG, type LayoutConfigState, type Orientation } from "./store";

const M_LAT = (6378137 * Math.PI) / 180;
const square = (s: number) =>
  [[0, 0], [s, 0], [s, s], [0, s]].map(([x, y]) => ({ lng: 100 + x / M_LAT, lat: y / M_LAT }));

const layout = DEFAULT_LAYOUT_CONFIG;
const fixed: Orientation = { tilt: 15, azimuth: 0, tracking: 0, rooftop: false, fpv: false };

describe("estimateLand", () => {
  const cases: [string, Partial<LayoutConfigState>, Partial<Orientation>][] = [
    ["fixed rows", {}, {}],
    ["single-axis trackers", { pitchM: 5 }, { tracking: 1 }],
    ["E-W pairs", { mode: "ew" }, {}],
    ["a flush pitched roof", { roofType: "pitched" }, { rooftop: true }],
    ["a roof with a leftover tracking value", {}, { rooftop: true, tracking: 1 }],
  ];
  it.each(cases)("matches the polygon site plan for %s", (_name, l, o) => {
    const cfg = { ...layout, ...l };
    const orient = { ...fixed, ...o };
    const land = estimateLand(2000, cfg, orient)!;
    const planOrient = orient.rooftop ? { ...orient, tracking: 0 as const } : orient;
    const plan = computeSitePlan({ ...cfg, points: square(land.sideM), orient: planOrient })!;
    expect(Math.abs(plan.kwp / 2000 - 1)).toBeLessThan(0.05);
  });

  it("does not add a module for rounding in the module power", () => {
    expect(estimateLand(199.62, { ...layout, modWp: 410.7 }, fixed)!.modules).toBe(486);
    expect(estimateLand(5, { ...layout, modWp: 400 }, fixed)!.modules).toBe(13);
  });

  it("returns null when an input is missing", () => {
    expect(estimateLand(0, layout, fixed)).toBeNull();
    expect(estimateLand(10, { ...layout, modWp: 0 }, fixed)).toBeNull();
    expect(estimateLand(10, { ...layout, modLenM: 0 }, fixed)).toBeNull();
    expect(estimateLand(10, { ...layout, utilizationPct: 0 }, fixed)).toBeNull();
  });
});

describe("layoutPatchForModule", () => {
  it("scales the module to the selected area and keeps its proportions", () => {
    const p = layoutPatchForModule({ Pmax_W: 600, area_m2: 2.8 }, layout);
    expect(p.modWp).toBe(600);
    expect(p.modLenM! * p.modWidM!).toBeCloseTo(2.8, 2);
    expect(p.modLenM! / p.modWidM!).toBeCloseTo(layout.modLenM / layout.modWidM, 2);
  });

  it("changes only the power when the area is unknown", () => {
    expect(layoutPatchForModule({ Pmax_W: 600, area_m2: 0 }, layout)).toEqual({ modWp: 600 });
  });
});
