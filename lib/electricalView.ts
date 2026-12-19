/** Everything the 3D preview shows about the electrical design: how much of it
 * is drawn, the labels, and the live state of one inverter. */
import { clearSkyPoa } from "./clearSky";
import { CENTRAL_INVERTER_MIN_W, TRANSFORMER_MIN_W } from "./electricalRoutes";
import { AIR_TEMP_C, cellTempC, inverterInputCurve, moduleSdm, operatingPoint, type StringGroup } from "./ivCurve";
import type { ElectricalSnapshot } from "./store";
import { acSide, systemHierarchy } from "./systemHierarchy";

const num = (n: number, digits: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const power = (w: number) => (w >= 1e6 ? `${num(w / 1e6, 2)} MW` : `${num(w / 1000, w < 10000 ? 1 : 0)} kW`);

/** Sample size so that a drawn row is one string (E-W rows hold two). */
export function electricalSample(e: ElectricalSnapshot, ewPairs: boolean) {
  return { cols: e.mps, rows: ewPairs ? Math.ceil(e.strPerInv / 2) : e.strPerInv };
}

export type SystemChainItem = { title: string; rating: string; shown: string };

export function electricalScene(e: ElectricalSnapshot, drawn: { perString: number; strings: number }) {
  const { module, inverter, mps, strPerInv, nInv } = e;
  const ac = acSide(inverter, e.acVolts, e.acPhases);
  const h = systemHierarchy(module, inverter, { mps, strPerInv, nInv }, module.Voc_V, ac);
  const transformer = h.system.acW >= TRANSFORMER_MIN_W;
  const chain: SystemChainItem[] = [
    {
      title: "Module",
      rating: `${num(module.Pmax_W, 0)} Wp · ${num(h.module.vmp, 1)} V · ${num(h.module.imp, 1)} A`,
      shown: `${num(h.system.modules, 0)} in the system`,
    },
    {
      title: `String of ${mps} in series`,
      rating: `${num(h.string.vmp, 0)} V · ${num(h.string.imp, 1)} A`,
      shown: `${drawn.perString} of ${mps} modules shown`,
    },
    {
      title: `Inverter, ${num(strPerInv, 0)} string${strPerInv === 1 ? "" : "s"} in parallel`,
      rating: `${num(h.inverter.imp, 0)} A DC · ${power(inverter.Paco_W)} AC`,
      shown: `${drawn.strings < strPerInv ? `${drawn.strings} of ${num(strPerInv, 0)}` : "All"} strings shown, ${
        nInv > 1 ? `1 of ${num(nInv, 0)} inverters` : "single inverter"
      }`,
    },
    {
      title: transformer ? "Transformer to grid" : "Meter to grid",
      rating: `${power(h.system.acW)} AC · ${num(ac.volts, 0)} V ${ac.phases}-phase${ac.assumed ? " (assumed)" : ""}`,
      shown: transformer ? "Voltage is on the inverter side" : "Whole system",
    },
  ];
  return { strings: strPerInv, transformer, central: inverter.Paco_W >= CENTRAL_INVERTER_MIN_W, chain };
}

export type Facing = { tiltDeg: number; azimuthCompassDeg: number };

/** One inverter right now under a clear sky. Null if the module has no diode
 * values to draw a curve from. */
export function liveInverter(
  e: ElectricalSnapshot,
  facings: Facing[],
  sun: { altitudeDeg: number; azimuthCompassDeg: number },
  closeMount: boolean,
) {
  const sdm = moduleSdm(e.module);
  if (!sdm) return null;
  const airC = AIR_TEMP_C - e.fpvDt;
  const groups: StringGroup[] = facings.map((f) => {
    const poaWm2 = 1000 * clearSkyPoa(sun.altitudeDeg, sun.azimuthCompassDeg, f.tiltDeg, f.azimuthCompassDeg);
    return { poaWm2, cellC: cellTempC(poaWm2, airC, closeMount), strings: e.strPerInv / facings.length };
  });
  const curve = inverterInputCurve(e.module, sdm, e.mps, groups);
  const mean = (key: "poaWm2" | "cellC") => groups.reduce((s, g) => s + g[key], 0) / groups.length;
  return { curve, op: operatingPoint(curve, e.inverter), poaWm2: mean("poaWm2"), cellC: mean("cellC") };
}

/** The same array at standard conditions, and chart limits that fit any hour. */
export function inverterReference(e: ElectricalSnapshot) {
  const sdm = moduleSdm(e.module);
  const reference = sdm && inverterInputCurve(e.module, sdm, e.mps, [{ poaWm2: 1000, cellC: 25, strings: e.strPerInv }]);
  return {
    reference,
    vMax: e.mps * e.module.Voc_V * 1.08,
    iMax: e.strPerInv * e.module.Isc_A * 1.12,
  };
}
