import { describe, expect, it } from "vitest";
import {
  boxSegmentDistance,
  computeSitePlan,
  planShapes,
  pointInPolygon,
  type SitePlanInputs,
  type XY,
} from "./sitePlan";

const M_LAT = (6378137 * Math.PI) / 180;
/** Metres around the equator, where east and north scale equally. */
const site = (...pts: [number, number][]) => pts.map(([x, y]) => ({ lng: 100 + x / M_LAT, lat: y / M_LAT }));

const base: SitePlanInputs = {
  points: site([0, 0], [20, 0], [20, 10], [0, 10]),
  modLenM: 2,
  modWidM: 1,
  modWp: 400,
  pitchM: 3,
  setbackM: 1,
  utilizationPct: 100,
  orientation: "portrait",
  mode: "standard",
  ewGapM: 0,
  roofType: "flat",
  orient: { tilt: 0, azimuth: 0, tracking: 0, rooftop: false, fpv: false },
};

/** Smallest clearance between any drawn module and the site boundary. */
function checkInside(inputs: SitePlanInputs) {
  const plan = computeSitePlan(inputs)!;
  const { primary, secondary } = planShapes(plan, "modules");
  const all = [...primary, ...secondary];
  expect(all.length).toBe(plan.fitModules);
  const o = plan.outline;
  const seg = (p: XY, a: XY, b: XY) => boxSegmentDistance(p.x, p.y, p.x, p.y, a, b);
  for (const quad of all) {
    for (const p of quad) {
      expect(pointInPolygon(p.x, p.y, o)).toBe(true);
      o.forEach((a, i) => expect(seg(p, a, o[(i + 1) % o.length])).toBeGreaterThan(inputs.setbackM - 0.001));
    }
    // A reflex corner of the site must not poke into a module either.
    for (const c of o) expect(pointInPolygon(c.x, c.y, quad)).toBe(false);
  }
  return plan;
}

describe("computeSitePlan", () => {
  it("matches a hand count on a rectangle", () => {
    // Inside the 1 m setback: 18 × 8 m. Rows of 2 m at 3 m pitch → 3 rows.
    // Modules of 1 m + 2 cm gap in 18 m → 17 per row.
    const plan = checkInside(base);
    expect(plan.rowCount).toBe(3);
    expect(plan.fitModules).toBe(51);
    expect(plan.kwp).toBeCloseTo(20.4);
  });

  it("turns modules in landscape", () => {
    // 2 m + 2 cm wide → 8 per row; 1 m deep rows at 3 m pitch → 3 rows.
    expect(checkInside({ ...base, orientation: "landscape" }).fitModules).toBe(24);
  });

  it("fills exactly edge to edge with no setback", () => {
    // 10 m = 2 + 4 × 2 → pitch clamped to 2.02 m gives 4 rows.
    const plan = computeSitePlan({ ...base, setbackM: 0, pitchM: 0.1 })!;
    expect(plan.rowCount).toBe(4);
  });

  it("applies utilization to the count but not to the drawing", () => {
    const plan = computeSitePlan({ ...base, utilizationPct: 50 })!;
    expect(plan.fitModules).toBe(51);
    expect(plan.modules).toBe(25);
  });

  it("uses the shorter footprint of tilted modules", () => {
    const tilted = { ...base, pitchM: 1.2, orient: { ...base.orient, tilt: 60 } };
    expect(computeSitePlan(tilted)!.rowCount).toBe(6); // 1 m deep rows, 1.2 m pitch, 8 m
  });

  it("places E-W modules in pairs", () => {
    const plan = checkInside({ ...base, mode: "ew" });
    expect(plan.fitModules % 2).toBe(0);
    expect(plan.fitModules).toBe(48); // 2.02 m per pair → 8 pairs × 3 rows
  });

  it("ignores E-W pairs while tracking", () => {
    const plan = computeSitePlan({ ...base, mode: "ew", orient: { ...base.orient, tracking: 1 } })!;
    expect(plan.table.mode).toBe("standard");
  });

  it("runs tracker rows along the axis", () => {
    // Axis N–S on a 20 × 10 m site: rows are 8 m long, spaced across 18 m.
    const plan = checkInside({ ...base, orient: { ...base.orient, tracking: 1 } });
    expect(plan.rowCount).toBe(6);
    expect(plan.fitModules).toBe(42);
  });

  it("faces rows toward the azimuth", () => {
    // East-facing: 8 m rows running north–south, same as the tracker case.
    const plan = checkInside({ ...base, orient: { ...base.orient, azimuth: -90 } });
    expect(plan.table.facingDeg).toBe(90);
    expect(plan.fitModules).toBe(42);
  });

  it("keeps every module inside concave and rotated sites", () => {
    const u = site([0, 0], [40, 0], [40, 30], [26, 30], [20, 9], [14, 30], [0, 30]);
    for (const azimuth of [0, -37, 45, 120]) {
      const plan = checkInside({ ...base, points: u, orient: { ...base.orient, azimuth, tilt: 20 } });
      expect(plan.fitModules).toBeGreaterThan(50);
    }
  });

  it("does not depend on the drawing direction", () => {
    const rev = [...base.points].reverse();
    expect(computeSitePlan({ ...base, points: rev })!.fitModules).toBe(51);
  });

  it("returns no modules when the setback swallows the site", () => {
    expect(computeSitePlan({ ...base, setbackM: 6 })!.fitModules).toBe(0);
  });

  it("rejects missing module dimensions", () => {
    expect(computeSitePlan({ ...base, modWidM: 0 })).toBeNull();
  });

  it("stays fast on very large sites", () => {
    const t = performance.now();
    const plan = computeSitePlan({ ...base, points: site([0, 0], [1500, 0], [1400, 1200], [0, 1000]) })!;
    expect(plan.fitModules).toBeGreaterThan(400_000);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});
