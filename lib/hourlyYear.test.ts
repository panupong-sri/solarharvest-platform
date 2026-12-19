import { describe, expect, it } from "vitest";
import { dailyTotals, dayCurve, dayLabel, hasHourly, hourBand, monthOf, percentile } from "./hourlyYear";

/** Every hour of day d (0-based) is d kW. */
const ramp = Array.from({ length: 8760 }, (_, i) => Math.floor(i / 24));

describe("hourlyYear", () => {
  it("maps days to calendar dates", () => {
    expect([0, 30, 31, 58, 59, 364].map(dayLabel)).toEqual(["1 Jan", "31 Jan", "1 Feb", "28 Feb", "1 Mar", "31 Dec"]);
    expect(monthOf(364)).toBe(11);
  });

  it("reads one day and sums it to kWh", () => {
    expect(dayCurve(ramp, 10)).toEqual(Array(24).fill(10));
    const totals = dailyTotals(ramp);
    expect(totals).toHaveLength(365);
    expect(totals[10]).toBe(240);
  });

  it("interpolates percentiles", () => {
    expect(percentile([0, 10], 0.1)).toBeCloseTo(1);
    expect(percentile([5], 0.9)).toBe(5);
  });

  it("limits the band to the chosen month", () => {
    const year = hourBand(ramp, null);
    expect(year.low[12]).toBeCloseTo(36.4);
    expect(year.high[12]).toBeCloseTo(327.6);
    const feb = hourBand(ramp, 1); // days 31 to 58
    expect(feb.low[0]).toBeCloseTo(33.7);
    expect(feb.high[0]).toBeCloseTo(55.3);
  });

  it("rejects results without a full year", () => {
    expect(hasHourly(undefined)).toBe(false);
    expect(hasHourly([1, 2])).toBe(false);
    expect(hasHourly(ramp)).toBe(true);
  });
});
