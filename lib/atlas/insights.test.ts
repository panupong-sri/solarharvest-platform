import { describe, expect, it } from "vitest";
import { MAP_AZIMUTHS, MAP_TILTS } from "./engine";
import { angleInsight, countryInsight, dayInsight, domeInsight, latitudeInsight, regionInsight, skyInsight, thailandInsight, worldInsight, yearInsight } from "./insights";
import type { Country, Province } from "./maps";

const country = (index: number, name: string, output: number, over: Partial<Country> = {}): Country => ({
  index,
  iso: name,
  name,
  cells: 9,
  area: 9,
  yield: output,
  heat: output / 200,
  season: 1,
  tilt: 10,
  extra: 0,
  ...over,
});
const countries = [country(0, "Sunland", 2000), country(1, "Cloudia", 1000), country(2, "Dot", 3000, { cells: 1 }), country(3, "Midway", 1500)];
const base = { weights: [1, 1, 2], lats: [10, -20, 40], countries, financed: false };

describe("world insights", () => {
  it("names the sunniest and least sunny countries, leaving out tiny ones", () => {
    const text = worldInsight({ ...base, layer: "cf", values: [10, 12, 14], plain: [] });
    expect(text).toContain("Among countries with at least 5 map cells, Sunland has the highest average and Cloudia the lowest");
    expect(text).toContain("makes 2.0 times as much");
    expect(text).not.toContain("Dot");
  });

  it("reports cheap land, and compares financing over the same land", () => {
    expect(worldInsight({ ...base, layer: "lcoe", values: [3, 5, 5], plain: [] })).toContain("25% of land");
    // The third cell has no rate, so it counts in neither figure.
    const text = worldInsight({ ...base, layer: "lcoe", financed: true, values: [3, 5, NaN], plain: [3, 3, 3] });
    expect(text).toContain("from 100% to 50%");
  });

  it("says when cold adds output", () => {
    const cold = [...countries, country(4, "Iceland", 900, { heat: -3 })];
    expect(worldInsight({ ...base, countries: cold, layer: "heat", values: [1, 2, 3], plain: [] })).toContain("In Iceland the cold adds 3.0% instead");
  });

  it("finds the tilt rule on both sides of the equator", () => {
    expect(worldInsight({ ...base, layer: "tilt", values: [8, 16, 32], plain: [] })).toContain("0.80 × latitude");
  });

  it("finds a sunny country that financing makes expensive", () => {
    expect(countryInsight(countries, [9, 5, 1, 3], false)).toContain("one curve");
    const text = countryInsight(countries, [9, 5, 1, 3], true);
    expect(text).toContain("Sunland is in the top quarter for output");
    expect(text).toContain("2 with lower output");
    expect(text).toContain("Midway is the cheapest at 3.0¢");
  });

  it("compares seasons by latitude and skips rows without land", () => {
    const months = Array.from({ length: 12 }, (_, m) => [m ? 4 : 2, NaN, m ? 6 : 1]);
    const text = latitudeInsight([0, 5, 55], months);
    expect(text).toContain("2.0 times the worst");
    expect(text).toContain("6.0 times");
  });
});

describe("Thailand insights", () => {
  const province = (name: string, region: string, output: number, cells = 9): Province => ({ name, thai: "", region, cells, yield: output, months: [], tilt: 1, heat: 1 });
  const list = [province("P1", "South", 1500, 1), province("P2", "North", 1400), province("P3", "North", 1200), province("P4", "South", 1350)];

  it("ranks by what is better and warns about small provinces", () => {
    const cf = thailandInsight(list, "cf", (p) => p.yield / 100);
    expect(cf).toContain("P2 does best at 14.0% and P3 worst at 12.0%, a gap of 17%");
    expect(cf).toContain("P1 scores 15.0%, but has only one map cell, too few to compare fairly");
    // Too small at both ends of the list.
    const both = [...list, province("P5", "North", 900, 2)];
    expect(thailandInsight(both, "cf", (p) => p.yield / 100)).toContain("P1 (15.0%, one map cell) and P5 (9.0%, 2 map cells) are too small");
    expect(thailandInsight(list, "lcoe", (p) => p.yield / 100)).toMatch(/^P3 does best/);
  });

  it("compares regions", () => {
    expect(regionInsight(list, "cf", (p) => p.yield / 100)).toContain("The South region leads with an average of 13.5%");
  });
});

describe("Sun lab insights", () => {
  const hourly = Array.from({ length: 8760 }, (_, i) => (i % 24 >= 8 && i % 24 < 16 ? (i < 744 ? 2 : 1) : 0));

  it("describes day length, including polar night and midnight sun", () => {
    const place = (name: string, lat: number) => ({ name, lat, lon: 0, tzHours: 0 });
    expect(domeInsight(place("Equator", 0), 79)).toContain("daylight lasts 12 h");
    expect(domeInsight(place("Equator", 0), 79)).toContain("climbs to 90°");
    expect(domeInsight(place("North", 80), 355)).toContain("doesn't rise");
    expect(domeInsight(place("North", 80), 171)).toContain("the sun never sets");
  });

  it("finds the best month and the midday share", () => {
    const text = yearInsight(hourly);
    expect(text).toContain("Jan is the strongest month and makes 2.0 times");
    expect(text).toContain("bring 50%");
  });

  it("counts poor days and survives a year with a dark day", () => {
    const dark = [...hourly];
    dark.fill(0, 8736);
    expect(dayInsight(hourly)).toContain("2.0 of the worst. 0 days fall");
    expect(dayInsight(dark)).toContain("makes almost nothing. 1 day falls");
  });

  it("finds how far the tilt can be off", () => {
    const values = MAP_TILTS.map((t) => MAP_AZIMUTHS.map(() => 1000 - (t - 30) ** 2 / 10));
    const text = angleInsight({ values, best: { tilt: 30, azimuth: 180, total: 1000 } });
    expect(text).toContain("any tilt from 20° to 40°");
    const pair = angleInsight({ values, best: { tilt: 30, azimuth: 180, total: 1000 } }, true);
    expect(pair).toContain("Standing them upright");
    expect(pair).not.toContain("facing away");
  });

  it("splits energy by sun height and time of day", () => {
    const up = Float32Array.from(hourly, (_, i) => (i % 24 >= 10 && i % 24 < 14 ? 0.9 : 0.3));
    const east = Float32Array.from(hourly, (_, i) => (i % 24 < 12 ? 1 : -1));
    const text = skyInsight({ up, east }, hourly);
    expect(text).toContain("50% of the energy");
    expect(text).toContain("evenly matched");
  });
});
