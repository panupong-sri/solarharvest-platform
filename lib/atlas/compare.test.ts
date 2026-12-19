import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { breakEven, costGroups, fixedCover, grouped, hectaresPerMw, matchingCapex, monthCurves, perHectare, PLACE_ISO, smooth, type PlaceRuns } from "./compare";
import { clockInsight, costInsight, gainInsight, heatInsight, landInsight, raceInsight, ridgeInsight, typeInsight, worthInsight } from "./compareInsights";
import { angleMap, decodeSite, type SiteInfo } from "./engine";
import { costFactor, defaultCosts } from "./lcoe";
import type { Finance } from "./maps";

const ATLAS = join(__dirname, "../../public/atlas");
const read = <T>(name: string) => JSON.parse(readFileSync(join(ATLAS, name), "utf8")) as T;
const costs = { capex: 0.5, om: 6, rate: 6, life: 25 };

describe("land", () => {
  it("spaces rows so the winter sun clears them, within limits", () => {
    expect(fixedCover(40, 35)).toBeCloseTo(0.42, 1);
    expect(fixedCover(-40, 35)).toBe(fixedCover(40, 35));
    expect(fixedCover(5, 5)).toBe(0.6);
    expect(fixedCover(70, 50)).toBe(0.3);
  });

  it("converts cover to energy and hectares", () => {
    expect(perHectare(1500, 0.5)).toBeCloseTo(1650, 6); // 1.1 MW on a hectare
    expect(hectaresPerMw(0.5)).toBeCloseTo(0.909, 3);
  });
});

describe("break-even", () => {
  it("gives equal LCOE at the limit", () => {
    const extra = breakEven(costs, 1.2, 2);
    expect(costFactor({ ...costs, capex: costs.capex * (1 + extra / 100) }, 2) / 1.2).toBeCloseTo(costFactor(costs, 2), 9);
    expect(breakEven(costs, 1)).toBeCloseTo(0, 9);
    expect(breakEven(costs, 0.9)).toBeLessThan(0);
  });

  it("finds the build cost that meets a target LCOE", () => {
    const capex = matchingCapex(3, 1500, costs);
    expect(costFactor({ ...costs, capex }) / 1500).toBeCloseTo(3, 9);
  });
});

describe("time averages", () => {
  it("averages months and smooths round the new year", () => {
    const hourly = Array.from({ length: 8760 }, (_, i) => (i < 744 ? 2 : 1));
    const months = monthCurves(hourly);
    expect([months[0][12], months[1][12], months[11][23]]).toEqual([2, 1, 1]);
    expect(smooth([3, 0, 0, 0], 3)).toEqual([1, 1, 0, 1]);
  });
});

describe("cost groups", () => {
  it("place every cost line and add up to the total", () => {
    for (const system of ["ground", "fpv", "rooftop"] as const) expect(grouped(system)).toBe(true);
    const sum = (v: number[]) => v.reduce((a, x) => a + x, 0);
    expect(sum(costGroups("ground", "large"))).toBeCloseTo(defaultCosts("farm").capex, 9);
    expect(sum(costGroups("fpv", "large"))).toBeCloseTo(defaultCosts("floating").capex, 9);
  });
});

describe("compare.json", () => {
  const places = read<PlaceRuns[]>("compare.json");
  const { sites } = read<{ sites: { id: string; country: string }[] }>("sites.json");

  it("covers every place with sensible runs and a financing rate", () => {
    expect(places.map((p) => p.id)).toEqual(sites.map((s) => s.id));
    const { extra } = read<Finance>("finance.json");
    for (const s of sites) expect(extra[PLACE_ISO[s.country]], s.country).toBeGreaterThanOrEqual(0);
    for (const { farm, floating, rooftop } of places) {
      expect(farm.dual.total).toBeGreaterThan(farm.single.total);
      expect(farm.dual.total).toBeGreaterThan(farm.fixed.total);
      expect(farm.ew.total).toBeLessThan(farm.fixed.total);
      expect(floating.total).toBeGreaterThan(farm.fixed.total);
      expect(rooftop.total).toBeLessThan(farm.fixed.total);
    }
  });
});

describe("losses", () => {
  it("scale the angle map without moving the best angle", () => {
    const info = read<{ sites: SiteInfo[] }>("sites.json").sites.find((s) => s.id === "berlin")!;
    const file = readFileSync(join(ATLAS, "sites/berlin.bin"));
    const site = decodeSite(info, new Uint8Array(file).buffer);
    const run = (loss: number) => angleMap(site, { type: "farm", arrangement: "fixed", cooling: 5, albedo: 0.2, tilt: 0, azimuth: 0, loss }).best;
    const [a, b] = [run(0), run(25)];
    expect([b.tilt, b.azimuth]).toEqual([a.tilt, a.azimuth]);
    expect(b.total / a.total).toBeCloseTo(0.75, 6);
  });
});

describe("comparison insights", () => {
  const flat = (v: number) => Array<number>(24).fill(v);

  it("describes the race, and a day without sun", () => {
    const text = raceInsight({ fixed: flat(1), ew: flat(0.9), single: flat(1.2), dual: flat(1.4) });
    expect(text).toContain("Dual-axis makes the most here, 40% more than fixed");
    expect(raceInsight({ fixed: flat(0), ew: flat(0) })).toContain("almost no sun");
    expect(raceInsight({ fixed: flat(1), ew: flat(0.9) })).toMatch(/Fixed panels make the most.*East-West panels make/);
  });

  it("says when the order changes per hectare", () => {
    expect(landInsight({ fixed: 100, ew: 95, dual: 130 }, { fixed: 100, ew: 150, dual: 40 })).toContain("Dual-axis makes the most per panel, but East-West makes the most per hectare, 50% more than fixed rows");
    expect(landInsight({ fixed: 100, ew: 95 }, { fixed: 100, ew: 270 })).toContain("per hectare, 2.7 times as much as fixed rows");
    expect(landInsight({ fixed: 100, ew: 95 }, { fixed: 100, ew: 80 })).toContain("Fixed rows lead on both");
    expect(landInsight({ fixed: 100, ew: 110 }, { fixed: 100, ew: 150 })).toContain("East-West leads on both measures here, with 50% more");
  });

  it("compares months, skipping months without sun", () => {
    const fixed = [flat(0), ...Array.from({ length: 11 }, () => flat(1))];
    const chosen = [flat(0.1), flat(1.5), ...Array.from({ length: 10 }, () => flat(0.9))];
    expect(ridgeInsight("single", chosen, fixed)).toContain("ranges from −10% in Mar to +50% in Feb");
    expect(ridgeInsight("fixed", fixed, fixed)).toContain("Choose another arrangement");
  });

  it("finds the longest poor spell across the new year", () => {
    const hourly = Array.from({ length: 8760 }, (_, i) => (i < 240 || i >= 8760 - 120 ? 0 : 1));
    expect(clockInsight(hourly)).toContain("lasts 15 days");
  });

  it("judges trackers and floating against their limits", () => {
    expect(gainInsight([{ name: "A", gain: 20 }, { name: "B", gain: 2 }])).toContain("adds 20% in A but only 2.0% in B. It adds 15% or more in 1 of 2");
    expect(worthInsight({ fixed: 3, single: 2.8 }, { single: 20 }, { single: 12 })).toMatch(/Single-axis is the cheapest at 2.80¢.*20% more to build.*inside/);
    expect(worthInsight({ fixed: 3, ew: 3.2 }, { ew: -5 }, { ew: 0 })).toMatch(/only if it costs at least 5.0% less.*above/);
    const text = typeInsight([{ name: "A", farm: 3, floating: 4, rooftop: 3.3 }], 1.5, 47);
    expect(text).toContain("more per kWh than a farm in all 1 places, by 33%");
    expect(text).toContain("costs 1.5% more to build, against 47% more now");
  });

  it("explains costs and heat", () => {
    expect(costInsight([1, 1, 1, 1, 1], [1, 2, 1.5, 1, 1], 15.2, "Bangkok")).toMatch(/30% more.*67% of the gap is structure.*15 hectares/);
    const hot = { name: "Hot", light: 2200, temp: 30, total: 1650 };
    const cool = { name: "Cool", light: 2100, temp: 5, total: 1800 };
    expect(heatInsight([hot, cool])).toContain("Hot gets 4.8% more sunlight on its panels than Cool, yet makes 8.3% less power");
    expect(heatInsight([{ ...hot, total: 1900 }, cool])).toMatch(/^Panels in/);
  });
});
