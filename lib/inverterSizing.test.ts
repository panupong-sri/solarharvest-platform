import { describe, expect, it } from "vitest";
import { getAdvisorRecommendation } from "./advisor";
import { dropRatedCurrentCap } from "./equipmentFilters";
import { autoInverterSizing, dcAcCheck, vmpHot } from "./stringDesign";
import type { InverterSpecs, ModuleSpecs } from "./types";

const pvModule = { name: "400 W", Pmax_W: 400, Vmp_V: 38.7, Isc_A: 10.9 } as ModuleSpecs;
// Sungrow SG60KU as older versions saved it, with rated current as Idcmax.
const oldCec = { name: "SG60KU", Paco_W: 60000, Idcmax_A: 87.1 } as InverterSpecs;
const mps = 16;

function ratioFor(idcmax: number | null) {
  const { strPerInv } = autoInverterSizing(60000, 1.2, mps, 400, 31, idcmax, pvModule.Isc_A);
  return dcAcCheck(mps, strPerInv, 400, 60000).ratio;
}

describe("inverter advisor and sizing", () => {
  it.each([
    [5, 800],
    [50, 800],
    [200, 800],
    [5000, 800],
    [20000, 1200],
  ])("asks for a reachable MPPT window at %i kWp", (kwp, volts) => {
    expect(getAdvisorRecommendation(kwp)?.mpptHighMin).toBe(volts);
  });

  it("sizes a CEC inverter to the target ratio, and still caps a custom one", () => {
    expect(ratioFor(null)).toBeGreaterThan(1.1);
    expect(ratioFor(87.1)).toBeLessThan(0.8);
  });

  it("removes the false cap from saved CEC designs only", () => {
    const saved = { module: pvModule, inverter: oldCec, strPerInv: 7, nInverters: 5 };
    const fixed = dropRatedCurrentCap(saved);
    expect(fixed.inverter).toMatchObject({ Idcmax_A: null, Idc_rated_A: 87.1 });
    expect(fixed.strPerInv).toBeNull();
    expect(dropRatedCurrentCap({ ...saved, strPerInv: 5 }).strPerInv).toBe(5);

    const custom = { ...saved, inverter: { ...oldCec, _custom: {} } };
    expect(dropRatedCurrentCap(custom)).toBe(custom);
  });

  it("drops string voltage when the cells are hot", () => {
    // CS1U-410MS: 13 in series meet a 570 V minimum at 25 °C but not at 70 °C.
    expect(13 * 44.5).toBeGreaterThan(570);
    expect(13 * vmpHot(44.5, -0.1476)).toBeCloseTo(492.2, 1);
  });
});
