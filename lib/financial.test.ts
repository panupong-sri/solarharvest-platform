import { describe, it, expect } from "vitest";
import { calcIRR, calculateFinancial } from "./financial";

describe("calcIRR", () => {
  it("solves a simple single-period 10% return exactly", () => {
    // -1000 now, +1100 in one year -> IRR = 10% by construction.
    expect(calcIRR([-1000, 1100])).toBeCloseTo(0.1, 6);
  });

  it("solves a multi-year, non-trivial cashflow stream", () => {
    // -1000 upfront, +300/yr for 5 years -> known IRR ≈ 15.24%
    const irr = calcIRR([-1000, 300, 300, 300, 300, 300]);
    expect(irr).not.toBeNull();
    expect(irr!).toBeCloseTo(0.1524, 3);
  });
});

describe("calculateFinancial", () => {
  it("matches hand-computed NPV/payback for a flat (no escalation/degradation) 2-year case", () => {
    // Cost 1000, no subsidy, generates 1000 kWh/yr at $1/kWh flat tariff, no O&M,
    // no escalation/degradation -> net $1000/yr. Cashflows: [-1000, 1000, 1000].
    const result = calculateFinancial({
      baseKwh: 1000,
      peakpower: 1,
      cost: 1000,
      subsidy: 0,
      tariff: 1,
      escalationPct: 0,
      degradationPct: 0,
      discountPct: 10,
      om: 0,
      lifeYears: 2,
    });
    expect(result.cashflows).toEqual([-1000, 1000, 1000]);
    expect(result.payback).toBeCloseTo(1, 5);
    // NPV at 10% discount: -1000 + 1000/1.1 + 1000/1.21
    const expectedNpv = -1000 + 1000 / 1.1 + 1000 / 1.21;
    expect(result.npv).toBeCloseTo(expectedNpv, 5);
  });

  it("puts payback where the cumulative cashflow crosses zero", () => {
    const flat = { baseKwh: 1000, peakpower: 1, subsidy: 0, tariff: 1, escalationPct: 0, degradationPct: 0, discountPct: 0, om: 0 };
    expect(calculateFinancial({ ...flat, cost: 2500, lifeYears: 5 }).payback).toBeCloseTo(2.5, 5);
    expect(calculateFinancial({ ...flat, cost: 2500, lifeYears: 2 }).payback).toBeNull();
    // A subsidy that covers the whole cost leaves nothing to pay back.
    expect(calculateFinancial({ ...flat, cost: 1000, subsidy: 1200, lifeYears: 2 }).payback).toBe(0);
  });

  it("applies degradation and tariff escalation compounding correctly", () => {
    const result = calculateFinancial({
      baseKwh: 100,
      peakpower: 1,
      cost: 0,
      subsidy: 0,
      tariff: 0.1,
      escalationPct: 5,
      degradationPct: 2,
      discountPct: 0,
      om: 0,
      lifeYears: 3,
    });
    // Year 2 gen = 100 * 0.98^1 = 98; rate = 0.1 * 1.05^1 = 0.105
    expect(result.rows[1].gen).toBeCloseTo(98, 6);
    expect(result.rows[1].rate).toBeCloseTo(0.105, 6);
    expect(result.rows[1].rev).toBeCloseTo(98 * 0.105, 6);
  });
});
