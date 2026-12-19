import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { calculateFinancial } from "../financial";
import { angleMap, decodeSite, type SiteInfo } from "./engine";
import { costFactor, defaultCosts } from "./lcoe";
import {
  countryMeans,
  distance,
  histogram,
  latitude,
  layerValues,
  MONTH_DAYS,
  ownerFactors,
  position,
  rowMeans,
  seasonality,
  SEASON_CAP,
  TYPE_YIELD,
  valueAt,
  type Cells,
  type World,
} from "./maps";

const ROOT = join(__dirname, "../../public/atlas");
const flat = MONTH_DAYS.map((d) => d * 4);

function world(over: Partial<Cells> = {}): World {
  const cells: Cells = {
    owner: [0, 0, 1],
    row: [0, 1, 1],
    col: [0, 0, 5],
    borrowed: [0, 0, 0],
    yield: [1000, 2000, 1500],
    months: flat.map((v) => [v, v, v]),
    tilt: [10, 20, 30],
    heat: [5, 5, 5],
    ...over,
  };
  return { built: "", source: "", west: 0, south: 59, step: 1, cells, countries: [{ iso: "AAA", name: "A" }, { iso: "BBB", name: "B" }] };
}

describe("costFactor", () => {
  it("gives the Financial tab's LCOE", () => {
    for (const [capex, om, rate, life, output] of [
      [0.52, 5.8, 6, 25, 1450],
      [1.6, 30, 12.5, 40, 900],
      [0.2, 2, 1, 10, 2200],
    ]) {
      const { lcoe } = calculateFinancial({
        baseKwh: output,
        peakpower: 1,
        cost: capex * 1000,
        subsidy: 0,
        tariff: 0.1,
        escalationPct: 0,
        degradationPct: 0.5,
        discountPct: rate,
        om,
        lifeYears: life,
      });
      expect(costFactor({ capex, om, rate, life }) / output).toBeCloseTo(lcoe! * 100, 9);
    }
  });

  it("adds country financing to the discount rate", () => {
    const costs = { capex: 0.5, om: 6, rate: 6, life: 25 };
    expect(costFactor(costs, 2)).toBeCloseTo(costFactor({ ...costs, rate: 8 }), 9);
  });

  it("uses the app's own estimates", () => {
    expect(defaultCosts("farm").capex).toBeCloseTo(0.46 * 1.07 * 1.05, 6);
    expect(defaultCosts("floating").capex).toBeGreaterThan(defaultCosts("farm").capex * 1.4);
  });
});

describe("map values", () => {
  it("works out capacity factor and LCOE, with gaps where financing is unknown", () => {
    const grid = world();
    expect(layerValues(grid, "cf", "farm", [])[1]).toBeCloseTo((2000 / 8760) * 100, 4);
    const factors = ownerFactors({ capex: 0.5, om: 6, rate: 6, life: 25 }, [1, undefined], 2);
    const lcoe = layerValues(grid, "lcoe", "farm", factors);
    expect(lcoe[0]).toBeCloseTo(lcoe[1] * 2, 4);
    expect(lcoe[2]).toBeNaN();
  });

  it("caps seasonality where the sun doesn't rise and ignores month length", () => {
    expect(seasonality(flat)).toBeCloseTo(1, 9);
    expect(seasonality([0, ...flat.slice(1)])).toBe(SEASON_CAP);
  });

  it("goes from value to colour position and back", () => {
    for (const layer of ["cf", "lcoe"] as const) {
      expect(valueAt(layer, position(layer, 5, [2, 10]), [2, 10])).toBeCloseTo(5, 9);
    }
    expect(position("cf", 99, [8, 25])).toBe(1);
  });

  it("counts land in the key and skips unknown cells", () => {
    expect(histogram([1, 9, NaN], [1, 3, 5], "cf", [0, 10], 2)).toEqual([0.25, 0.75]);
  });

  it("averages by row and weights countries by area", () => {
    const grid = world();
    expect(rowMeans(grid, [10, 20, 40])).toEqual([10, 30]);
    const [a, b] = countryMeans(grid, { updated: "", extra: { AAA: 1.5 } });
    expect(latitude(grid, 0)).toBe(59.5);
    // The southern cell is slightly larger, so its lower yield counts for more.
    expect(a.yield).toBeLessThan(1500);
    expect(a.yield).toBeGreaterThan(1480);
    expect([a.extra, b.extra]).toEqual([1.5, undefined]);
  });

  it("measures distance across the date line", () => {
    expect(distance(0, 179.5, 0, -179.5)).toBeCloseTo(111.2, 0);
  });
});

describe("the Sun lab places", () => {
  it("agree with the map, and give its floating and rooftop scaling", () => {
    const { sites } = JSON.parse(readFileSync(join(ROOT, "sites.json"), "utf8")) as { sites: SiteInfo[] };
    const gaps: [string, number][] = [];
    const sums = { farm: 0, floating: 0, rooftop: 0 };
    const map = JSON.parse(readFileSync(join(ROOT, "world.json"), "utf8")) as World;
    for (const info of sites) {
      const site = decodeSite(info, new Uint8Array(readFileSync(join(ROOT, "sites", `${info.id}.bin`))).buffer);
      const best = (type: keyof typeof sums) => angleMap(site, { type, arrangement: "fixed", cooling: 5, loss: 14, albedo: 0.2, tilt: 0, azimuth: 0 }).best.total;
      const farm = best("farm");
      // The map cell around each place, from PVGIS's own model. A cell is about
      // 100 km wide, so coasts and mountains differ from the exact spot.
      const cell = map.cells.row.findIndex((r, i) => r === Math.floor(info.lat + 56) && map.cells.col[i] === Math.floor(info.lon + 180));
      if (cell >= 0) gaps.push([info.name, map.cells.yield[cell] / farm - 1]);
      sums.farm += 1;
      sums.floating += best("floating") / farm;
      sums.rooftop += best("rooftop") / farm;
    }
    expect(gaps.length).toBeGreaterThan(14);
    expect(gaps.filter(([, gap]) => Math.abs(gap) > 0.1)).toEqual([]);
    expect(sums.floating / sites.length).toBeCloseTo(TYPE_YIELD.floating, 2);
    expect(sums.rooftop / sites.length).toBeCloseTo(TYPE_YIELD.rooftop, 2);
  }, 60_000);
});
