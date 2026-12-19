import { describe, it, expect } from "vitest";
import { simBattery, findKnee, LP_MONTH_DAYS } from "./battery";
import type { SweepPoint } from "./battery";

const HOURS_PER_YEAR = LP_MONTH_DAYS.reduce((a, d) => a + d, 0) * 24; // 8760

describe("simBattery", () => {
  it("with zero capacity, exactly mirrors raw hourly surplus/deficit (no buffering possible)", () => {
    const genH = Array(HOURS_PER_YEAR).fill(5);
    const loadH = Array(HOURS_PER_YEAR).fill(3);
    const result = simBattery(genH, loadH, 0, 0.9, 0.96, 0.5);
    expect(result.annExport).toBeCloseTo(2 * HOURS_PER_YEAR, 5);
    expect(result.annImport).toBeCloseTo(0, 5);
    expect(result.annBatOut).toBeCloseTo(0, 5);
  });

  it("with lossless round-trip efficiency, perfectly buffers an alternating +/-5kW pattern within capacity", () => {
    // 10 kWh usable, 10 kW max power, eta=1 (no losses) — every other hour
    // charges 5 kWh in, then discharges exactly 5 kWh back out, so nothing
    // should ever touch the grid.
    const genH: number[] = [];
    const loadH: number[] = [];
    for (let i = 0; i < HOURS_PER_YEAR; i++) {
      if (i % 2 === 0) {
        genH.push(5);
        loadH.push(0);
      } else {
        genH.push(0);
        loadH.push(5);
      }
    }
    const result = simBattery(genH, loadH, 10, 1.0, 1.0, 1.0);
    expect(result.annImport).toBeCloseTo(0, 5);
    expect(result.annExport).toBeCloseTo(0, 5);
  });

  it("splits round-trip loss equally between charge and discharge via sqrt(eta)", () => {
    // Single charge/discharge pair, generous capacity so SoC never clips.
    const genH = [10, 0, ...Array(HOURS_PER_YEAR - 2).fill(0)];
    const loadH = [0, 10, ...Array(HOURS_PER_YEAR - 2).fill(0)];
    const eta = 0.81; // sqrt(0.81) = 0.9 exactly, easy to hand-verify
    const result = simBattery(genH, loadH, 100, 1.0, eta, 1.0);
    // Hour 0: charge 10 kWh in at etaC=0.9 -> soc rises by 9 kWh (usable*0.5 + 9, well under 100 cap).
    // Hour 1: need 10 kWh out; drain limited by soc (50 + 9 = 59 kWh available) so full 10/0.9=11.11 kWh
    // drained is available, delivering 11.11*0.9=10 kWh exactly -> covers the full 10 kWh load, no import.
    expect(result.annImport).toBeCloseTo(0, 5);
    expect(result.annExport).toBeCloseTo(0, 5);
  });
});

describe("findKnee", () => {
  it("picks the point where self-sufficiency gain per kWh drops below the 1pp/kWh threshold", () => {
    const sweep: SweepPoint[] = [
      { cap: 0, usable: 0, selfSufficiency: 20, selfConsumption: 20, annImport: 0, annExport: 0, saving: 0, payback: 0, lcos: 0, mImport: [] },
      { cap: 0.5, usable: 0.45, selfSufficiency: 25, selfConsumption: 25, annImport: 0, annExport: 0, saving: 0, payback: 0, lcos: 0, mImport: [] },
      { cap: 1.0, usable: 0.9, selfSufficiency: 30, selfConsumption: 30, annImport: 0, annExport: 0, saving: 0, payback: 0, lcos: 0, mImport: [] },
      // gain flattens to 0.4pp per 0.5kWh = 0.8pp/kWh, below threshold
      { cap: 1.5, usable: 1.35, selfSufficiency: 30.4, selfConsumption: 30, annImport: 0, annExport: 0, saving: 0, payback: 0, lcos: 0, mImport: [] },
      { cap: 2.0, usable: 1.8, selfSufficiency: 30.8, selfConsumption: 30, annImport: 0, annExport: 0, saving: 0, payback: 0, lcos: 0, mImport: [] },
    ];
    expect(findKnee(sweep)).toBe(2);
  });
});
