"use client";

import { useState } from "react";
import { clearSkyPoa } from "@/lib/clearSky";
import { AIR_TEMP_C, cellTempC, inverterInputCurve, moduleSdm, operatingPoint, type OperatingStatus } from "@/lib/ivCurve";
import { dcAcCheck, HOT_CELL_C, mpsBounds, vmpHot, vocCold } from "@/lib/stringDesign";
import { computeSunPosition } from "@/lib/sunPosition";
import type { InverterSpecs, ModuleSpecs } from "@/lib/types";
import { C, Figure, Legend, Plot, Range, Stat, fmt, path } from "./kit";

/** One real CEC pair, copied from GET /equipment/specs so the figures work
 * without the API: Jinko JKM410M-72HL-V and KACO blueplanet 40.0 TL3 M1. */
export const EXAMPLE_MODULE: ModuleSpecs = {
  type: "module",
  name: "Jinko_Solar_Co___Ltd_JKM410M_72HL_V",
  Pmax_W: 409.9,
  Vmp_V: 42.3,
  Imp_A: 9.69,
  Voc_V: 50.4,
  Isc_A: 10.6,
  eta_pct: 20.91,
  gamma_r: -0.372,
  beta_oc: -0.1623,
  alpha_sc: 0.0068,
  N_s: 144,
  Technology: "Mono-c-Si",
  area_m2: 1.96,
  sdm: { a_ref: 2.058733, I_L_ref: 10.843816, I_o_ref: 2.344987e-10, R_s: 0.180446, R_sh_ref: 63.441051, Adjust: 7.936498 },
};
export const EXAMPLE_INVERTER: InverterSpecs = {
  type: "inverter",
  name: "KACO__blueplanet_40_0_TL3_M1__480V_",
  Paco_W: 40000,
  Pdco_W: 41010,
  Vdco_V: 760,
  Pso_W: 81.4,
  eta_pct: 97.54,
  Vdcmax_V: 850,
  Idcmax_A: null,
  Idc_rated_A: 54,
  Mppt_low_V: 390,
  Mppt_high_V: 850,
};

const PAIR = "a 410 Wp module and a 40 kW inverter from the CEC list";
const LOW = EXAMPLE_INVERTER.Mppt_low_V;
const HIGH = EXAMPLE_INVERTER.Mppt_high_V;

/* ================================================ string voltage window */

const MPS_MIN = 7;
const MPS_MAX = 20;

type Fit = "good" | "hot" | "bad";
const FIT: Record<Fit, { color: string; label: string }> = {
  good: { color: C.green, label: "Fits, hot and cold" },
  hot: { color: C.sun, label: "Safe, but leaves the window when hot" },
  bad: { color: C.red, label: "Outside the limits" },
};

export function StringVoltageFigure() {
  const [mps, setMps] = useState(14);
  const [tMin, setTMin] = useState(-10);

  const cold = vocCold(EXAMPLE_MODULE.Voc_V, EXAMPLE_MODULE.beta_oc, tMin);
  const hot = vmpHot(EXAMPLE_MODULE.Vmp_V, EXAMPLE_MODULE.beta_oc);
  const bounds = mpsBounds(cold, EXAMPLE_INVERTER.Vdcmax_V, EXAMPLE_MODULE.Vmp_V, LOW, HIGH);
  const longest = Math.min(bounds.mpsMaxVoc, bounds.mpsMaxMppt);
  const fitOf = (n: number): Fit => (n < bounds.mpsMinMppt || n > longest ? "bad" : n * hot < LOW ? "hot" : "good");
  const counts = Array.from({ length: MPS_MAX - MPS_MIN + 1 }, (_, i) => MPS_MIN + i);
  const yMax = 1300;

  return (
    <Figure
      title="Fig. — How many modules fit on one string"
      controls={
        <>
          <Range label="Modules per string" value={mps} min={MPS_MIN} max={MPS_MAX} onChange={setMps} />
          <Range label="Design minimum temperature" value={tMin} min={-30} max={25} unit="°C" onChange={setTMin} />
        </>
      }
      stats={
        <>
          <Stat label="Cold Voc" value={fmt(mps * cold)} unit=" V" hint={`${fmt(cold, 1)} V per module`} />
          <Stat label="Vmp at 25 °C" value={fmt(mps * EXAMPLE_MODULE.Vmp_V)} unit=" V" />
          <Stat label={`Vmp at ${HOT_CELL_C} °C`} value={fmt(mps * hot)} unit=" V" hint={`${fmt(hot, 1)} V per module`} />
          <Stat label="Allowed length" value={`${bounds.mpsMinMppt}–${longest}`} unit=" modules" />
          <Stat label="This string" value={FIT[fitOf(mps)].label} />
        </>
      }
      caption={`Uses the String Designer's own formulas with ${PAIR}. Each bar runs from the string's lowest working voltage (Vmp at a ${HOT_CELL_C} °C cell) up to its highest possible voltage (Voc on the coldest morning). The green band is the inverter's MPPT window, ${LOW}–${HIGH} V. A colder site lifts the top of every bar, so the longest safe string gets shorter.`}
    >
      <Plot
        ariaLabel="Voltage range of a string for each number of modules, against the inverter's MPPT window"
        height={280}
        xDomain={[MPS_MIN - 0.6, MPS_MAX + 0.6]}
        yDomain={[0, yMax]}
        xTicks={counts}
        xLabel="modules per string"
        yLabel="string voltage (V)"
        hover={(v) => {
          const n = Math.min(MPS_MAX, Math.max(MPS_MIN, Math.round(v)));
          return {
            x: n,
            title: `${n} modules`,
            rows: [
              { label: "Cold Voc", value: `${fmt(n * cold)} V` },
              { label: "Vmp at 25 °C", value: `${fmt(n * EXAMPLE_MODULE.Vmp_V)} V` },
              { label: `Vmp at ${HOT_CELL_C} °C`, value: `${fmt(n * hot)} V` },
              { label: FIT[fitOf(n)].label, value: "", color: FIT[fitOf(n)].color },
            ],
          };
        }}
      >
        {({ x, y, iw }) => (
          <>
            <rect x={0} y={y(HIGH)} width={iw} height={y(LOW) - y(HIGH)} fill={C.green} opacity={0.1} />
            {[
              { v: HIGH, label: `MPPT top ${HIGH} V, used as the voltage limit`, at: "start" as const, dy: -5 },
              { v: LOW, label: `MPPT bottom ${LOW} V`, at: "end" as const, dy: 14 },
            ].map((l) => (
              <g key={l.v}>
                <line x1={0} x2={iw} y1={y(l.v)} y2={y(l.v)} stroke={C.ink} strokeDasharray="4 3" />
                <text x={l.at === "end" ? iw - 4 : 4} y={y(l.v) + l.dy} textAnchor={l.at} fontSize={10.5} fill={C.ink}>
                  {l.label}
                </text>
              </g>
            ))}
            {counts.map((n) => {
              const top = y(Math.min(yMax, n * cold));
              const mid = y(n * EXAMPLE_MODULE.Vmp_V);
              return (
                <g key={n} opacity={n === mps ? 1 : 0.5}>
                  <rect x={x(n) - 8} y={top} width={16} height={y(n * hot) - top} rx={2} fill={FIT[fitOf(n)].color} />
                  <line x1={x(n) - 8} x2={x(n) + 8} y1={mid} y2={mid} stroke={C.surface} strokeWidth={2} />
                  {n === mps && (
                    <rect x={x(n) - 11} y={top - 3} width={22} height={y(n * hot) - top + 6} rx={3} fill="none" stroke={C.ink} strokeWidth={1.5} />
                  )}
                </g>
              );
            })}
          </>
        )}
      </Plot>
      <Legend
        items={[
          ...(["good", "hot", "bad"] as const).map((k) => ({ label: FIT[k].label, color: FIT[k].color, kind: "bar" as const })),
          { label: "MPPT window", color: C.green, kind: "area" },
        ]}
      />
      <p className="px-2 pb-2 text-[11px] text-muted-foreground">The white line in each bar marks Vmp at 25 °C.</p>
    </Figure>
  );
}

/* ====================================================== DC/AC clipping */

/** An equinox day at 15° N, panels tilted 15° south. */
const DAY = new Date(Date.UTC(2026, 2, 20));
const STEP_H = 0.1;
const LIGHT = Array.from({ length: 141 }, (_, i) => {
  const h = 5 + i * STEP_H;
  const sun = computeSunPosition(15, h, DAY);
  return { h, poa: clearSkyPoa(sun.altitudeDeg, sun.azimuthCompassDeg, 15, 180) };
});

const CLIP_STATUS = {
  undersized: "Few panels for the inverter",
  good: "Good ratio",
  "moderate-clipping": "Moderate clipping",
  "heavy-clipping": "Heavy clipping",
} as const;

function clippedDay(ratio: number, airC: number) {
  const pts = LIGHT.map(({ h, poa }) => {
    const heat = 1 + (EXAMPLE_MODULE.gamma_r / 100) * (cellTempC(1000 * poa, airC, false) - 25);
    const want = ratio * poa * heat;
    return { h, want, out: Math.min(1, want) };
  });
  const sum = (k: "want" | "out") => pts.reduce((s, p) => s + p[k] * STEP_H, 0);
  return { pts, want: sum("want"), out: sum("out") };
}

export function ClippingFigure() {
  const [ratio, setRatio] = useState(1.4);
  const [air, setAir] = useState(25);
  const day = clippedDay(ratio, air);
  const clipped = day.want - day.out;
  const hours = day.pts.filter((p) => p.want > 1).length * STEP_H;
  // One "string" of 100 W on a 100 W inverter turns the app's check into a pure ratio.
  const status = dcAcCheck(1, ratio, 100, 100).status;
  const yMax = 2;

  return (
    <Figure
      title="Fig. — One clear day at different DC/AC ratios"
      controls={
        <>
          <Range label="DC/AC ratio" value={ratio} min={0.7} max={2} step={0.05} digits={2} unit="×" onChange={setRatio} />
          <Range label="Air temperature" value={air} min={-5} max={40} unit="°C" onChange={setAir} />
        </>
      }
      stats={
        <>
          <Stat label="Delivered" value={fmt(day.out, 1)} unit=" kWh per kW AC" />
          <Stat label="Clipped" value={fmt((clipped / day.want) * 100, 1)} unit="%" hint={`${fmt(clipped, 2)} kWh per kW AC`} />
          <Stat label="Time at the limit" value={fmt(hours, 1)} unit=" h" />
          <Stat label="App's verdict" value={CLIP_STATUS[status]} />
        </>
      }
      caption="Clear equinox day at 15° N, open rack, with conversion losses left out. Output is per kilowatt of inverter. Panels seldom reach their rated power because they run warm, so a ratio slightly above 1 clips little or nothing. Adding more panels widens the day's shoulders while the top is cut off. A clear day is the worst case: over a whole year, with clouds, the clipped share is smaller."
    >
      <Plot
        ariaLabel="Inverter output through a clear day, with the clipped part shaded"
        height={240}
        xDomain={[5, 19]}
        yDomain={[0, yMax]}
        xTicks={[6, 8, 10, 12, 14, 16, 18]}
        yTicks={[0, 0.5, 1, 1.5, 2]}
        xFmt={(v) => `${v}:00`}
        yFmt={(v) => fmt(v, 1)}
        xLabel="solar time"
        yLabel="kW per kW of inverter"
        hover={(h) => {
          const p = day.pts.reduce((b, q) => (Math.abs(q.h - h) < Math.abs(b.h - h) ? q : b));
          const minutes = Math.round(p.h * 60);
          return {
            x: p.h,
            title: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`,
            rows: [
              { label: "Delivered", value: fmt(p.out, 2), color: C.sun, y: p.out },
              { label: "Without the limit", value: fmt(p.want, 2), color: C.blue, y: p.want },
            ],
          };
        }}
      >
        {({ x, y, iw }) => {
          const want = day.pts.map((p) => [x(p.h), y(p.want)] as [number, number]);
          const out = day.pts.map((p) => [x(p.h), y(p.out)] as [number, number]);
          return (
            <>
              <path d={`${path(want)}${path([...out].reverse()).replace("M", "L")}Z`} fill={C.blue} opacity={0.25} />
              <path d={path(want)} stroke={C.blue} strokeWidth={2} strokeDasharray="5 4" fill="none" />
              <path d={path(out)} stroke={C.sun} strokeWidth={2.5} fill="none" />
              <line x1={0} x2={iw} y1={y(1)} y2={y(1)} stroke={C.ink} strokeDasharray="2 3" />
              <text x={4} y={y(1) - 5} fontSize={10.5} fill={C.ink}>
                inverter limit
              </text>
            </>
          );
        }}
      </Plot>
      <Legend
        items={[
          { label: "Delivered output", color: C.sun },
          { label: "Without the inverter limit", color: C.blue, kind: "dash" },
          { label: "Clipped energy", color: C.blue, kind: "area" },
        ]}
      />
    </Figure>
  );
}

/* ===================================================== operating point */

const SDM = moduleSdm(EXAMPLE_MODULE)!;
const STATUS: Record<OperatingStatus, string> = {
  mppt: "MPPT: at the maximum power point",
  window: "Edge of the MPPT window",
  clipping: "Clipping: moved to a higher voltage",
  off: "Off: too little light or voltage",
};

export function OperatingPointFigure() {
  const [light, setLight] = useState(800);
  const [mps, setMps] = useState(15);
  const [strings, setStrings] = useState(8);

  const cellC = cellTempC(light, AIR_TEMP_C, false);
  const curve = inverterInputCurve(EXAMPLE_MODULE, SDM, mps, [{ poaWm2: light, cellC, strings }]);
  const op = operatingPoint(curve, EXAMPLE_INVERTER);
  const running = op.rOhm !== null;
  const vMax = 1000;
  const iMax = 140;
  const pMax = 70;
  const loadEnd = op.rOhm ? Math.min(vMax, iMax * op.rOhm) : 0;
  const points = curve?.points ?? [];
  const hoverFor = (kind: "i" | "p") => (v: number) => {
    if (!curve || v > curve.voc) return null;
    const i = curve.currentAt(v);
    const kw = (v * i) / 1000;
    return {
      x: v,
      title: `${fmt(v)} V`,
      rows: [
        kind === "i"
          ? { label: "Current", value: `${fmt(i, 1)} A`, color: C.blue, y: i }
          : { label: "DC power", value: `${fmt(kw, 1)} kW`, color: C.blue, y: kw },
      ],
    };
  };

  return (
    <Figure
      title="Fig. — Where the inverter sits on the curve"
      controls={
        <>
          <Range label="Light on modules" value={light} min={0} max={1100} step={20} unit=" W/m²" onChange={setLight} />
          <Range label="Modules per string" value={mps} min={8} max={17} onChange={setMps} />
          <Range label="Strings on the inverter" value={strings} min={4} max={12} onChange={setStrings} />
        </>
      }
      stats={
        <>
          <Stat label="State" value={STATUS[op.status]} />
          <Stat label="Voltage" value={running ? fmt(op.v) : "—"} unit=" V" />
          <Stat label="Current" value={running ? fmt(op.i, 1) : "—"} unit=" A" />
          <Stat label="DC → AC" value={`${fmt(op.dcW / 1000, 1)} → ${fmt(op.acW / 1000, 1)}`} unit=" kW" />
          <Stat label="Load R" value={op.rOhm ? fmt(op.rOhm, 1) : "—"} unit=" Ω" />
          <Stat label="Cell temperature" value={fmt(cellC)} unit=" °C" />
        </>
      }
      caption={`Runs the same code as the live curve on the Advanced Cal tab, with ${PAIR}. Try 12 strings in full sun to see clipping: the point slides right, away from the peak. Then shorten the strings to 9 and the peak falls below the ${LOW} V window, so the inverter waits at its edge. These settings ignore the string checks on purpose, to show what each limit does.`}
    >
      <Plot
        ariaLabel="Current against voltage at the inverter input, with the load line and operating point"
        height={220}
        xDomain={[0, vMax]}
        yDomain={[0, iMax]}
        xLabel="voltage (V)"
        yLabel="current (A)"
        hover={hoverFor("i")}
      >
        {({ x, y, ih }) => (
          <>
            <rect x={x(LOW)} y={0} width={x(HIGH) - x(LOW)} height={ih} fill={C.green} opacity={0.1} />
            <path d={path(points.map((p) => [x(p.v), y(p.i)]))} stroke={C.blue} strokeWidth={2} fill="none" />
            {op.rOhm && (
              <line x1={x(0)} y1={y(0)} x2={x(loadEnd)} y2={y(loadEnd / op.rOhm)} stroke={C.sun} strokeWidth={2} strokeDasharray="6 4" />
            )}
            {running && <circle cx={x(op.v)} cy={y(op.i)} r={6} fill={C.sun} stroke={C.surface} strokeWidth={2} />}
          </>
        )}
      </Plot>
      <Plot
        ariaLabel="DC power against voltage at the inverter input, with the operating point"
        height={200}
        xDomain={[0, vMax]}
        yDomain={[0, pMax]}
        xLabel="voltage (V)"
        yLabel="DC power (kW)"
        hover={hoverFor("p")}
      >
        {({ x, y, iw, ih }) => (
          <>
            <rect x={x(LOW)} y={0} width={x(HIGH) - x(LOW)} height={ih} fill={C.green} opacity={0.1} />
            <line x1={0} x2={iw} y1={y(EXAMPLE_INVERTER.Pdco_W / 1000)} y2={y(EXAMPLE_INVERTER.Pdco_W / 1000)} stroke={C.ink} strokeDasharray="2 3" />
            <text x={4} y={y(EXAMPLE_INVERTER.Pdco_W / 1000) - 5} fontSize={10.5} fill={C.ink}>
              rated DC input
            </text>
            <path d={path(points.map((p) => [x(p.v), y((p.v * p.i) / 1000)]))} stroke={C.blue} strokeWidth={2} fill="none" />
            {running && <circle cx={x(op.v)} cy={y(op.dcW / 1000)} r={6} fill={C.sun} stroke={C.surface} strokeWidth={2} />}
          </>
        )}
      </Plot>
      <Legend
        items={[
          { label: "Array now", color: C.blue },
          { label: "Operating point", color: C.sun, kind: "dot" },
          { label: "Load line, slope 1/R", color: C.sun, kind: "dash" },
          { label: "MPPT window", color: C.green, kind: "area" },
        ]}
      />
    </Figure>
  );
}
