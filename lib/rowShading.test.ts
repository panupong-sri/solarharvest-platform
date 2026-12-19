import { describe, expect, it } from "vitest";
import {
  beamFactor, optimizePitch, rowLayout, rowShadingParams, shadedFraction, shadeFreePitch, shadeYear, shadingLossPct,
  type RowLayout,
} from "./rowShading";
import type { LayoutGeometryInputs } from "./sitePlan";
import type { Orientation } from "./store";
import { computeSunPosition } from "./sunPosition";

const inputs: LayoutGeometryInputs = {
  modLenM: 1.722, modWidM: 1.038, pitchM: 1.22, orientation: "landscape", mode: "standard", ewGapM: 0, roofType: "flat",
};
const south: Orientation = { tilt: 17, azimuth: 0, tracking: 0, rooftop: false, fpv: false };
const LAT = 13.6;
const row = rowLayout(inputs, south)!;
const DEC21 = new Date(Date.UTC(2026, 11, 21));
const shadeAt = (r: RowLayout, pitch: number, hour: number, lat = LAT, date = DEC21) => {
  const sun = computeSunPosition(lat, hour, date);
  return shadedFraction(r, pitch, sun.altitudeDeg, sun.azimuthCompassDeg);
};
const loss = (r: RowLayout, pitch: number, lat = LAT) => shadingLossPct(r, shadeYear(r, lat), pitch);

describe("shadedFraction", () => {
  it("shows why the winter-noon pitch was not enough", () => {
    expect(shadeAt(row, 1.23, 12)).toBe(0);
    expect(shadeAt(row, 1.23, 9)).toBeGreaterThan(0.03);
    expect(shadeAt(row, 1.23, 8)).toBeGreaterThan(0.1);
  });

  it("matches pvlib.shading.shaded_fraction1d", () => {
    // [altitude, azimuth, facing, tilt, pitch, pvlib result] for a 1.038 m module
    for (const [alt, az, facingDeg, tiltDeg, pitch, want] of PVLIB) {
      expect(shadedFraction({ ...row, facingDeg, tiltDeg }, pitch, alt, az)).toBeCloseTo(want, 5);
    }
  });

  it("ignores a sun that is down or behind the panel", () => {
    expect(shadedFraction(row, 1, -5, 180)).toBe(0);
    expect(shadedFraction({ ...row, tiltDeg: 60 }, 0.6, 10, 0)).toBe(0);
  });
});

describe("beamFactor", () => {
  it("drops a whole diode section for a thin shadow", () => {
    expect(beamFactor(row, 0.01)).toBeCloseTo(0.99 * 0.75);
    expect(beamFactor({ ...row, blocks: 2 }, 0.01)).toBeCloseTo(0.99 * (2 / 3));
    expect(beamFactor({ ...row, tracker: true }, 0.2)).toBeCloseTo(0.8);
    expect(beamFactor(row, 0)).toBe(1);
  });
});

describe("annual loss", () => {
  it("never rises with pitch", () => {
    for (const tracking of [0, 1] as const) {
      const r = rowLayout(inputs, { ...south, tracking })!;
      const year = shadeYear(r, 40);
      let last = Infinity;
      for (let p = 1; p < 6; p += 0.05) {
        const l = shadingLossPct(r, year, p);
        expect(l).toBeLessThanOrEqual(last + 1e-9);
        last = l;
      }
    }
  });

  it("is zero for flat panels and mirrors across the equator", () => {
    expect(loss(rowLayout(inputs, { ...south, tilt: 0 })!, 1.06)).toBe(0);
    const north = rowLayout(inputs, { ...south, azimuth: 180 })!;
    expect(loss(north, 1.3, -35)).toBeCloseTo(loss(row, 1.3, 35), 0);
  });
});

describe("optimizePitch", () => {
  const year = shadeYear(row, LAT);

  it("finds the tightest centimetre under the limit", () => {
    for (const limit of [0.5, 1, 3]) {
      const s = optimizePitch(row, year, LAT, "limit", limit);
      expect(s.lossPct).toBeLessThanOrEqual(limit);
      expect(shadingLossPct(row, year, s.pitchM - 0.01)).toBeGreaterThan(limit);
      expect(s.limited).toBe(false);
    }
  });

  it("clears 9:00–15:00 all year, and only just", () => {
    for (const azimuth of [0, -40, 90]) {
      const r = rowLayout(inputs, { ...south, azimuth })!;
      const { pitchM } = optimizePitch(r, shadeYear(r, LAT), LAT, "window", 1);
      let worst = 0;
      let tighter = 0;
      for (let m = 0; m < 12; m++)
        for (let h = 9; h <= 15; h += 0.25) {
          const date = new Date(Date.UTC(2026, m, 21));
          worst = Math.max(worst, shadeAt(r, pitchM, h, LAT, date));
          tighter = Math.max(tighter, shadeAt(r, pitchM - 0.02, h, LAT, date));
        }
      expect(worst).toBeLessThan(1e-6);
      expect(tighter).toBeGreaterThan(0);
    }
  });

  it("maximizes energy per ground area", () => {
    const s = optimizePitch(row, year, LAT, "energy", 1);
    const perArea = (p: number) => (100 - shadingLossPct(row, year, p)) / p;
    for (let p = s.pitchM < 1.1 ? 1.02 : s.pitchM - 0.1; p < 4; p += 0.07) {
      expect(perArea(s.pitchM)).toBeGreaterThanOrEqual(perArea(p) - 1e-6);
    }
  });

  it("flags high latitudes where the winter sun is below the design floor", () => {
    expect(shadeFreePitch(row, 62).floored).toBe(true);
    expect(shadeFreePitch(row, 40).floored).toBe(false);
  });

  it("never suggests overlapping rows", () => {
    const flat = rowLayout(inputs, { ...south, tilt: 0 })!;
    for (const goal of ["limit", "window", "energy"] as const)
      expect(optimizePitch(flat, shadeYear(flat, LAT), LAT, goal, 1).pitchM).toBeCloseTo(1.06);
  });
});

describe("rowShadingParams", () => {
  it("sends the pitch that is drawn, and nothing for unsupported layouts", () => {
    expect(rowShadingParams({ ...inputs, pitchM: 0.2 }, { ...south, tilt: 0 })).toEqual({
      row_pitch: 1.058, row_width: 1.038, row_blocks: 3,
    });
    expect(rowShadingParams({ ...inputs, mode: "ew" }, south)).toBeUndefined();
    expect(rowShadingParams(inputs, { ...south, tracking: 2 })).toBeUndefined();
    expect(rowShadingParams({ ...inputs, roofType: "pitched" }, { ...south, rooftop: true })).toBeUndefined();
  });
});

/** Reference values from pvlib 0.15. */
const PVLIB: [number, number, number, number, number, number][] = [
  [30, 130, 180, 17, 1.23, 0.075552],
  [10, 120, 180, 17, 1.23, 0.336287],
  [20, 200, 180, 30, 1.5, 0.330022],
  [15, 95, 90, 25, 1.4, 0.455610],
  [12, 300, 220, 35, 2, 0.000000],
  [50, 180, 180, 20, 1.1, 0.136100],
];
