import { describe, expect, it } from "vitest";
import { electricalRoutes, type P3, type RouteSite } from "./electricalRoutes";
import { samplePanelGrid } from "./samplePanelGrid";
import { nightFactor, moonPosition, sunIntensityFromAltitude, twilightFill } from "./sunLighting";

const array = { minX: -6, maxX: 6, minZ: -4, maxZ: 4 };
const roof = { minX: -6.4, maxX: 6.4, minZ: -8.9, maxZ: 4.4 };
const sites: RouteSite[] = [
  { mount: "farm", array },
  { mount: "rooftop-flat", array, roof, deckY: 7.2 },
  { mount: "rooftop-pitched", houseW: 12, halfDepth: 5, wallH: 3, overhang: 0.35 },
  { mount: "fpv", array, shoreR: 14 },
];
const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe.each(sites)("routes on $mount", (site) => {
  const left = site.mount === "farm";
  const terminals = [-2, 0, 2].map((z) =>
    (left ? [-5, 0, 5] : [5, 0, -5]).map((x): P3 => [x, site.mount === "rooftop-flat" ? 8 : 4 - z / 4, z]),
  );

  it.each([false, true])("connects modules to the pole (transformer: %s)", (transformer) => {
    const r = electricalRoutes(site, terminals, transformer);
    r.strings.forEach((s, k) => {
      expect(s.plus[0]).toEqual(terminals[k][2]);
      expect(dist(s.plus.at(-1)!, r.inverter.pos)).toBeLessThan(0.5);
      expect(dist(s.minus.at(-1)!, r.inverter.pos)).toBeLessThan(0.5);
    });
    expect(dist(r.ac[0], r.inverter.pos)).toBeLessThan(0.5);
    expect(dist(r.ac.at(-1)!, r.grid.pos)).toBeLessThan(1.7);
    expect(dist(r.feed[0], r.grid.pos)).toBeLessThan(3);
    expect(r.feed.at(-1)).toEqual([r.pole.base[0], expect.any(Number), r.pole.base[2]]);
    expect(r.grid.kind).toBe(transformer ? "transformer" : "meter");
    for (const p of [...r.ac, ...r.feed, ...r.strings.flatMap((s) => [...s.plus, ...s.minus])]) {
      expect(p.every(Number.isFinite)).toBe(true);
      expect(p[1]).toBeGreaterThan(0);
    }
  });
});

describe("sample size", () => {
  const inputs = {
    modLenM: 1.7, modWidM: 1, pitchM: 3, setbackM: 1, tiltDeg: 20, orientation: "portrait" as const,
    ewGapM: 0, azimuthDeg: 0, rooftop: false, roofType: "flat" as const,
  };
  it.each(["standard", "ew"] as const)("keeps 30 modules by default and shrinks on request (%s)", (mode) => {
    expect(samplePanelGrid({ ...inputs, mode }).panels).toHaveLength(30);
    expect(samplePanelGrid({ ...inputs, mode, cols: 24, rows: 8 }).panels).toHaveLength(30);
    expect(samplePanelGrid({ ...inputs, mode, cols: 4, rows: 1 }).panels).toHaveLength(mode === "ew" ? 8 : 4);
  });
});

describe("moonlight", () => {
  it("is absent by day, full at night, and starts where the sun's light ends", () => {
    expect(nightFactor(20)).toBe(0);
    expect(nightFactor(-2)).toBe(0);
    expect(sunIntensityFromAltitude(-2)).toBe(0);
    expect(nightFactor(-30)).toBe(1);
    expect(twilightFill(30)).toBe(0);
    expect(twilightFill(0)).toBe(1);
  });
  it("stands opposite the sun, never too low", () => {
    expect(moonPosition(-60, 350)).toEqual({ altitudeDeg: 60, azimuthCompassDeg: 170 });
    expect(moonPosition(-3, 90).altitudeDeg).toBe(25);
  });
});
