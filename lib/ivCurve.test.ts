import { describe, expect, it } from "vitest";
import { cellTempC, inverterInputCurve, moduleSdm, operatingPoint } from "./ivCurve";
import type { InverterSpecs, ModuleSpecs } from "./types";

// Canadian_Solar_Inc__CS1U_395MS. Expected values come from pvlib.
const pv = {
  type: "module",
  name: "CS1U",
  Pmax_W: 395.5,
  Vmp_V: 43.9,
  Imp_A: 9.01,
  Voc_V: 53.3,
  Isc_A: 9.55,
  alpha_sc: 0.005978,
  sdm: {
    a_ref: 2.007785,
    I_L_ref: 9.557842,
    I_o_ref: 2.790844e-11,
    R_s: 0.360367,
    R_sh_ref: 438.867615,
    Adjust: 7.279665,
  },
} as ModuleSpecs;
const sdm = moduleSdm(pv)!;

const inverter = (over: Partial<InverterSpecs> = {}) =>
  ({ Paco_W: 60000, Pdco_W: 61000, Pso_W: 100, Mppt_low_V: 500, Mppt_high_V: 1000, ...over }) as InverterSpecs;

const at = (poaWm2: number, cellC: number, mps = 1, strings = 1) =>
  inverterInputCurve(pv, sdm, mps, [{ poaWm2, cellC, strings }])!;

describe("module curve", () => {
  it.each([
    [1000, 25, 53.3, 9.55, 43.9, 9.01],
    [800, 50, 48.86023, 7.75204, 39.92084, 7.26005],
    [100, 10, 51.26636, 0.94739, 44.83741, 0.8991],
  ])("matches pvlib at %i W/m² and %i °C", (g, t, voc, isc, vmp, imp) => {
    const c = at(g, t);
    const near = (got: number, want: number) => expect(Math.abs(got / want - 1)).toBeLessThan(0.005);
    near(c.voc, voc);
    near(c.isc, isc);
    near(c.mpp.v, vmp);
    near(c.mpp.i, imp);
  });

  it("matches pvlib SAPM cell temperature", () => {
    expect(cellTempC(800, 25, false)).toBeCloseTo(50.858, 2);
    expect(cellTempC(800, 25, true)).toBeCloseTo(64.565, 2);
  });

  it("reads custom modules and rejects missing values", () => {
    expect(moduleSdm({ ...pv, sdm: undefined, _custom: { ...sdm } })).toEqual(sdm);
    expect(moduleSdm({ ...pv, sdm: undefined })).toBeNull();
  });
});

describe("inverter input", () => {
  it("scales voltage by modules and current by strings", () => {
    const one = at(1000, 25);
    const many = at(1000, 25, 16, 8);
    expect(many.mpp.v).toBeCloseTo(one.mpp.v * 16, 0);
    expect(many.mpp.i).toBeCloseTo(one.mpp.i * 8, 1);
  });

  it("adds the currents of both E-W facings at one voltage", () => {
    const groups = [
      { poaWm2: 900, cellC: 45, strings: 2 },
      { poaWm2: 300, cellC: 32, strings: 2 },
    ];
    const both = inverterInputCurve(pv, sdm, 16, groups)!;
    const [a, b] = groups.map((g) => inverterInputCurve(pv, sdm, 16, [g])!);
    expect(both.currentAt(600)).toBeCloseTo(a.currentAt(600) + b.currentAt(600), 6);
  });

  it("has no curve in the dark", () => {
    expect(inverterInputCurve(pv, sdm, 16, [{ poaWm2: 0, cellC: 25, strings: 8 }])).toBeNull();
  });
});

describe("operating point", () => {
  it("sits at maximum power, with R = V / I", () => {
    const c = at(1000, 25, 16, 8);
    const op = operatingPoint(c, inverter());
    expect(op.status).toBe("mppt");
    expect(op.v).toBe(c.mpp.v);
    expect(op.rOhm).toBeCloseTo(op.v / op.i);
  });

  it("clips at a higher voltage on the rated input", () => {
    const c = at(1000, 25, 16, 8);
    const op = operatingPoint(c, inverter({ Paco_W: 30000, Pdco_W: 31000 }));
    expect(op.status).toBe("clipping");
    expect(op.v).toBeGreaterThan(c.mpp.v);
    expect(op.dcW).toBeCloseTo(31000, 0);
    expect(op.acW).toBeCloseTo(30000, 0);
  });

  it("stays inside the MPPT window", () => {
    const op = operatingPoint(at(1000, 25, 16, 8), inverter({ Mppt_low_V: 750 }));
    expect(op).toMatchObject({ status: "window", v: 750 });
  });

  it("ignores the window of custom inverters, which have none", () => {
    expect(operatingPoint(at(1000, 25, 16, 8), inverter({ Mppt_low_V: 0, Mppt_high_V: 0 })).status).toBe("mppt");
  });

  it("is off at night, in very weak light, or below the window", () => {
    expect(operatingPoint(null, inverter()).status).toBe("off");
    expect(operatingPoint(at(2, 25, 16, 1), inverter()).status).toBe("off");
    expect(operatingPoint(at(1000, 25, 5, 8), inverter()).status).toBe("off");
  });
});
