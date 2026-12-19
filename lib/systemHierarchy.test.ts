import { describe, expect, it } from "vitest";
import { acCurrent, acSide, drawnItems, systemHierarchy } from "./systemHierarchy";
import type { InverterSpecs, ModuleSpecs } from "./types";

const pv = { Pmax_W: 410.7, Vmp_V: 44.5, Imp_A: 9.23, Voc_V: 53.6, Isc_A: 9.7 } as ModuleSpecs;
const inv = (name: string, Paco_W: number, custom = false) =>
  ({ name, Paco_W, ...(custom ? { _custom: {} } : {}) }) as InverterSpecs;
const sun33 = inv("Huawei_Technologies_Co___Ltd___SUN2000_33KTL_US", 33000);

describe("system hierarchy", () => {
  it("adds voltage in series and current in parallel", () => {
    const ac = acSide(sun33, 480, null);
    const h = systemHierarchy(pv, sun33, { mps: 14, strPerInv: 7, nInv: 5 }, 58.766, ac);
    expect(h.string).toMatchObject({ modules: 14, vmp: 623, imp: 9.23, isc: 9.7 });
    expect(h.string.vocCold).toBeCloseTo(822.7, 1);
    expect(h.string.dcW).toBeCloseTo(5749.8);
    expect(h.inverter.vmp).toBe(623);
    expect(h.inverter.imp).toBeCloseTo(64.61);
    expect(h.inverter.isc).toBeCloseTo(67.9);
    expect(h.inverter.acA).toBeCloseTo(39.7, 1);
    expect(h.system).toMatchObject({ modules: 490, strings: 35, acW: 165000 });
    expect(h.system.dcW).toBeCloseTo(201243);
    expect(h.system.acA).toBeCloseTo(198.5, 1);
    expect(h.system.dcAc).toBeCloseTo(1.22, 2);
  });

  it("is the module itself when every count is 1", () => {
    const h = systemHierarchy(pv, sun33, { mps: 1, strPerInv: 1, nInv: 1 }, 58.766, acSide(sun33, null, null));
    expect(h.string).toEqual(h.module);
    expect(h.inverter).toMatchObject(h.module);
    expect(h.system.acA).toBe(h.inverter.acA);
  });

  it("takes the AC voltage from the CEC name, then assumes one", () => {
    expect(acSide(inv("ABB__TRIO_60_0_TL_OUTD_US_480__480V_", 60000), null, null)).toEqual({ volts: 480, phases: 3, assumed: false });
    expect(acSide(inv("Fronius_USA__Primo_3_8_1_208_240__240V_", 3800), null, null)).toEqual({ volts: 240, phases: 1, assumed: false });
    expect(acSide(sun33, null, null)).toEqual({ volts: 400, phases: 3, assumed: true });
    expect(acSide(inv("Mine__480V_", 5000, true), null, null)).toEqual({ volts: 230, phases: 1, assumed: true });
    expect(acSide(sun33, 415, 1)).toEqual({ volts: 415, phases: 1, assumed: false });
  });

  it("uses √3 only for three phases", () => {
    expect(acCurrent(2300, { volts: 230, phases: 1 })).toBe(10);
    expect(acCurrent(165000, { volts: 400, phases: 3 })).toBeCloseTo(238.2, 1);
  });

  it("shortens long runs", () => {
    expect(drawnItems(3, 4)).toEqual([1, 2, 3]);
    expect(drawnItems(14, 4)).toEqual([1, 2, null, 14]);
    expect(drawnItems(0, 4)).toEqual([]);
  });
});
