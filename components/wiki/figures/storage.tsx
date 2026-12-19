"use client";

import { useMemo, useState } from "react";
import { BAT_CHEM, LP_MONTH_DAYS, LP_PRESETS, applyPreset, runBatteryOptimizer, type BatteryChemistryKey } from "@/lib/battery";
import { C, Figure, Legend, Plot, Range, Segmented, Stat, fmt, path } from "./kit";

/** Mock clear-ish daily PV shape (kWh per hour per kWp), 4.5 peak-sun-hours/day. */
const PSH = 4.5;
const GEN_SHAPE = (() => {
  const raw = Array.from({ length: 24 }, (_, h) => Math.pow(Math.max(0, Math.sin((Math.PI * (h + 0.5 - 6)) / 12)), 1.3));
  const tot = raw.reduce((a, v) => a + v, 0);
  return raw.map((v) => (v / tot) * PSH);
})();

const PRESET_LABELS: Record<string, string> = {
  residential: "Residential",
  office: "Office",
  industrial: "Industrial",
  daytime: "Daytime",
  flat: "Flat",
};

function lerpHourly(arr: number[], t: number) {
  const u = Math.min(23, Math.max(0, t - 0.5));
  const i = Math.floor(u);
  const f = u - i;
  return arr[i] * (1 - f) + arr[Math.min(23, i + 1)] * f;
}

function scMetrics(gen: number[], load: number[]) {
  let sc = 0;
  let g = 0;
  let l = 0;
  for (let h = 0; h < 24; h++) {
    sc += Math.min(gen[h], load[h]);
    g += gen[h];
    l += load[h];
  }
  return { sc, g, l, scPct: g ? (sc / g) * 100 : 0, ssPct: l ? (sc / l) * 100 : 0 };
}

/* ================================================= self-consumption day */

export function SelfConsumptionFigure() {
  const [preset, setPreset] = useState("residential");
  const [kwp, setKwp] = useState(5);
  const [dailyLoad, setDailyLoad] = useState(20);

  const gen = GEN_SHAPE.map((v) => v * kwp);
  const load = useMemo(() => applyPreset(preset, dailyLoad), [preset, dailyLoad]);
  const m = scMetrics(gen, load);

  const ts = Array.from({ length: 241 }, (_, i) => i / 10);
  const series = ts.map((t) => ({ t, g: lerpHourly(gen, t), l: lerpHourly(load, t) }));
  const yMax = Math.max(1, ...gen, ...load) * 1.15;

  const sweep = useMemo(() => {
    const out: { k: number; sc: number; ss: number }[] = [];
    for (let k = 0.5; k <= 20; k += 0.5) {
      const r = scMetrics(
        GEN_SHAPE.map((v) => v * k),
        load
      );
      out.push({ k, sc: r.scPct, ss: r.ssPct });
    }
    return out;
  }, [load]);

  return (
    <Figure
      title="Fig. — One day of generation vs load"
      controls={
        <>
          <Segmented
            label="Load shape (app presets)"
            value={preset}
            onChange={setPreset}
            options={Object.keys(LP_PRESETS).map((k) => ({ value: k, label: PRESET_LABELS[k] ?? k }))}
          />
          <Range label="PV size" value={kwp} min={1} max={20} step={0.5} digits={1} unit=" kWp" onChange={setKwp} />
          <Range label="Daily load" value={dailyLoad} min={5} max={60} unit=" kWh" onChange={setDailyLoad} />
        </>
      }
      stats={
        <>
          <Stat label="Generation" value={fmt(m.g, 1)} unit=" kWh" />
          <Stat label="Self-consumed" value={fmt(m.sc, 1)} unit=" kWh" />
          <Stat label="Exported" value={fmt(m.g - m.sc, 1)} unit=" kWh" />
          <Stat label="Imported" value={fmt(m.l - m.sc, 1)} unit=" kWh" />
          <Stat label="SC%" value={fmt(m.scPct, 0)} unit="%" hint="self-consumed ÷ generation" />
          <Stat label="SS%" value={fmt(m.ssPct, 0)} unit="%" hint="self-consumed ÷ load" />
        </>
      }
      caption="Load shapes are the Load tab's own presets, scaled to the daily total. The green area is counted in both ratios; the orange wash is exported at feed-in tariff, the red wash is bought from the grid. Hour by hour, self-consumption is min(generation, load) — exactly what computeSelfConsumption() sums. The lower chart sweeps PV size for this load: SS% saturates while SC% keeps falling."
    >
      <Plot
        ariaLabel="Hourly generation and load with self-consumed, exported and imported areas"
        height={240}
        xDomain={[0, 24]}
        yDomain={[0, yMax]}
        xTicks={[0, 3, 6, 9, 12, 15, 18, 21, 24]}
        xFmt={(v) => `${v}h`}
        yFmt={(v) => fmt(v, yMax < 4 ? 1 : 0)}
        xLabel="hour of day"
        yLabel="kW (kWh per hour)"
        hover={(t) => {
          const h = Math.min(23, Math.max(0, Math.floor(t)));
          return {
            x: h + 0.5,
            title: `${h}:00–${h + 1}:00`,
            rows: [
              { label: "Generation", value: `${fmt(gen[h], 2)} kWh`, color: C.sun, y: gen[h] },
              { label: "Load", value: `${fmt(load[h], 2)} kWh`, color: C.blue, y: load[h] },
              { label: "Self-consumed", value: `${fmt(Math.min(gen[h], load[h]), 2)} kWh` },
              { label: gen[h] > load[h] ? "Exported" : "Imported", value: `${fmt(Math.abs(gen[h] - load[h]), 2)} kWh` },
            ],
          };
        }}
      >
        {({ x, y, ih }) => {
          const top = (k: "g" | "l") => series.map((p) => [x(p.t), y(p[k])] as [number, number]);
          const minPts = series.map((p) => [x(p.t), y(Math.min(p.g, p.l))] as [number, number]);
          const rev = (pts: [number, number][]) => [...pts].reverse().map(([a, b]) => `L${a.toFixed(1)},${b.toFixed(1)}`).join("");
          return (
            <>
              <path d={`${path(minPts)}L${x(24)},${ih}L${x(0)},${ih}Z`} fill={C.green} opacity={0.35} />
              <path d={`${path(top("g"))}${rev(minPts)}Z`} fill={C.sun} opacity={0.18} />
              <path d={`${path(top("l"))}${rev(minPts)}Z`} fill={C.red} opacity={0.14} />
              <path d={path(top("g"))} stroke={C.sun} strokeWidth={2} fill="none" />
              <path d={path(top("l"))} stroke={C.blue} strokeWidth={2} fill="none" />
            </>
          );
        }}
      </Plot>
      <Legend
        items={[
          { label: "Generation", color: C.sun },
          { label: "Load", color: C.blue },
          { label: "Self-consumed", color: C.green, kind: "area" },
          { label: "Exported", color: C.sun, kind: "area" },
          { label: "Imported", color: C.red, kind: "area" },
        ]}
      />
      <Plot
        ariaLabel="Self-consumption and self-sufficiency versus PV size"
        height={170}
        xDomain={[0, 20]}
        yDomain={[0, 100]}
        yTicks={[0, 25, 50, 75, 100]}
        yFmt={(v) => `${v}%`}
        xLabel="PV size (kWp)"
        hover={(k) => {
          const d = sweep.reduce((b, q) => (Math.abs(q.k - k) < Math.abs(b.k - k) ? q : b), sweep[0]);
          return {
            x: d.k,
            title: `${fmt(d.k, 1)} kWp`,
            rows: [
              { label: "SC%", value: `${fmt(d.sc)}%`, color: C.green, y: d.sc },
              { label: "SS%", value: `${fmt(d.ss)}%`, color: C.blue, y: d.ss },
            ],
          };
        }}
      >
        {({ x, y }) => {
          const last = sweep[sweep.length - 1];
          return (
            <>
              <line x1={x(kwp)} x2={x(kwp)} y1={y(0)} y2={y(100)} stroke={C.ink} strokeDasharray="3 3" opacity={0.5} />
              <path d={path(sweep.map((d) => [x(d.k), y(d.sc)]))} stroke={C.green} strokeWidth={2} fill="none" />
              <path d={path(sweep.map((d) => [x(d.k), y(d.ss)]))} stroke={C.blue} strokeWidth={2} fill="none" />
              <text x={x(last.k) - 2} y={y(last.sc) - 6} textAnchor="end" fontSize={10.5} fill={C.ink}>
                SC% (self-consumption)
              </text>
              <text x={x(last.k) - 2} y={y(last.ss) - 6} textAnchor="end" fontSize={10.5} fill={C.ink}>
                SS% (self-sufficiency)
              </text>
            </>
          );
        }}
      </Plot>
    </Figure>
  );
}

/* ====================================================== battery sweep */

const GEN_MONTH = [0.62, 0.72, 0.9, 1.05, 1.15, 1.2, 1.2, 1.12, 0.98, 0.82, 0.66, 0.58];
const LOAD_MONTH = [1.1, 1.05, 1, 0.95, 0.95, 1.05, 1.15, 1.15, 1, 0.95, 1, 1.1];
const DEMO_KWP = 6;
const DEMO_LOAD = 22;

function demoYear() {
  const loadDay = applyPreset("residential", DEMO_LOAD);
  const genH: number[] = [];
  const loadH: number[] = [];
  for (let m = 0; m < 12; m++) {
    for (let d = 0; d < LP_MONTH_DAYS[m]; d++) {
      // small deterministic day-to-day weather wobble so the year isn't 365 identical days
      const w = 0.7 + 0.3 * Math.abs(Math.sin(m * 31 + d * 2.3));
      for (let h = 0; h < 24; h++) {
        genH.push(GEN_SHAPE[h] * DEMO_KWP * GEN_MONTH[m] * w);
        loadH.push(loadDay[h] * LOAD_MONTH[m]);
      }
    }
  }
  return { genH, loadH };
}

/** Same dispatch rules as simBattery(), but recording state of charge for a window of hours. */
function socTrace(genH: number[], loadH: number[], cap: number, dod: number, eta: number, crate: number, from: number, hours: number) {
  const usable = cap * dod;
  const maxPwr = cap * crate;
  const e = Math.sqrt(Math.max(eta, 0.01));
  let soc = usable * 0.5;
  const out: number[] = [];
  for (let i = 0; i < from + hours; i++) {
    const net = (genH[i] || 0) - (loadH[i] || 0);
    if (net >= 0) soc += Math.min(net, maxPwr, (usable - soc) / e) * e;
    else soc -= Math.min(-net / e, maxPwr, soc);
    if (i >= from) out.push(usable ? (soc / usable) * 100 : 0);
  }
  return out;
}

export function BatterySweepFigure() {
  const [chem, setChem] = useState<Exclude<BatteryChemistryKey, "Custom">>("LFP");
  const c = BAT_CHEM[chem];
  const year = useMemo(demoYear, []);
  const res = useMemo(
    () =>
      runBatteryOptimizer(year.genH, year.loadH, {
        dod: c.dod / 100,
        eta: c.eta / 100,
        cycles: c.cycles,
        crate: 0.5,
        cost: 300,
        capMax: 25,
        buyPrice: 0.25,
        fitPrice: 0.05,
      }),
    [year, c]
  );
  const knee = res.sweep[res.kneeIdx];
  const marg = res.sweep.slice(1).map((p, i) => ({ cap: p.cap, g: (p.selfSufficiency - res.sweep[i].selfSufficiency) / (p.cap - res.sweep[i].cap) }));
  const fromHour = (31 + 28 + 31 + 9) * 24; // 10 April
  const traceKnee = useMemo(() => socTrace(year.genH, year.loadH, knee.cap, c.dod / 100, c.eta / 100, 0.5, fromHour, 72), [year, knee.cap, c, fromHour]);
  const traceBig = useMemo(() => socTrace(year.genH, year.loadH, knee.cap * 2, c.dod / 100, c.eta / 100, 0.5, fromHour, 72), [year, knee.cap, c, fromHour]);

  return (
    <Figure
      title="Fig. — The optimizer's sweep and where the knee lands"
      controls={
        <Segmented
          label="Chemistry"
          value={chem}
          onChange={setChem}
          options={[
            { value: "LFP", label: "LFP" },
            { value: "NMC", label: "NMC" },
            { value: "VRLA", label: "Lead-acid" },
          ]}
        />
      }
      stats={
        <>
          <Stat label="Recommended (knee)" value={fmt(knee.cap, 1)} unit=" kWh" hint={`${fmt(knee.usable, 1)} kWh usable`} />
          <Stat label="Self-sufficiency" value={fmt(knee.selfSufficiency, 0)} unit="%" hint={`${fmt(res.sweep[0].selfSufficiency, 0)}% without battery`} />
          <Stat label="Annual saving" value={`$${fmt(knee.saving)}`} />
          <Stat label="Payback" value={knee.payback >= 99 ? "—" : fmt(knee.payback, 1)} unit=" yr" />
          <Stat label="LCOS" value={`$${fmt(knee.lcos, 3)}`} unit="/kWh" />
        </>
      }
      caption={`Runs the app's own runBatteryOptimizer() on a mock year (${DEMO_KWP} kWp PV, ${DEMO_LOAD} kWh/day residential load, $300/kWh, $0.25 buy / $0.05 feed-in). Top: self-sufficiency climbs steeply, then flattens. Middle: the extra self-sufficiency each kWh buys; the knee is the last size before that drops under 1 pp/kWh. Bottom: over three spring days the knee-sized battery cycles fully, while a battery twice as big never empties — capacity you pay for but rarely use. Lead-acid's 50% DoD pushes the knee to a much larger nameplate. This mock year has day-to-day weather; the Battery tab repeats one average day per month, so its results look smoother.`}
    >
      <Plot
        ariaLabel="Self-sufficiency versus battery capacity"
        height={200}
        xDomain={[0, 25]}
        yDomain={[0, 100]}
        yTicks={[0, 25, 50, 75, 100]}
        yFmt={(v) => `${v}%`}
        yLabel="self-sufficiency"
        xLabel="battery capacity (kWh)"
        hover={(cap) => {
          const p = res.sweep.reduce((b, q) => (Math.abs(q.cap - cap) < Math.abs(b.cap - cap) ? q : b), res.sweep[0]);
          return {
            x: p.cap,
            title: `${fmt(p.cap, 1)} kWh nameplate`,
            rows: [
              { label: "Self-sufficiency", value: `${fmt(p.selfSufficiency, 1)}%`, color: C.blue, y: p.selfSufficiency },
              { label: "Annual saving", value: `$${fmt(p.saving)}` },
              { label: "Payback", value: p.payback >= 99 ? "—" : `${fmt(p.payback, 1)} yr` },
            ],
          };
        }}
      >
        {({ x, y, ih }) => (
          <>
            <path d={`${path(res.sweep.map((p) => [x(p.cap), y(p.selfSufficiency)]))}L${x(25)},${ih}L${x(0)},${ih}Z`} fill={C.blue} opacity={0.08} />
            <path d={path(res.sweep.map((p) => [x(p.cap), y(p.selfSufficiency)]))} stroke={C.blue} strokeWidth={2} fill="none" />
            <line x1={x(knee.cap)} x2={x(knee.cap)} y1={y(knee.selfSufficiency)} y2={ih} stroke={C.ink} strokeDasharray="3 3" />
            <circle cx={x(knee.cap)} cy={y(knee.selfSufficiency)} r={5.5} fill={C.ink} stroke={C.surface} strokeWidth={2} />
            <text x={x(knee.cap) + 9} y={y(knee.selfSufficiency) + 16} fontSize={10.5} fill={C.ink} fontWeight={600}>
              knee · {fmt(knee.cap, 1)} kWh
            </text>
          </>
        )}
      </Plot>
      <Plot
        ariaLabel="Marginal self-sufficiency gain per kWh of battery"
        height={140}
        xDomain={[0, 25]}
        yDomain={[0, Math.max(4, Math.ceil(Math.max(...marg.map((m) => m.g))))]}
        yLabel="gain (pp per kWh)"
        xLabel="battery capacity (kWh)"
        hover={(cap) => {
          const p = marg.reduce((b, q) => (Math.abs(q.cap - cap) < Math.abs(b.cap - cap) ? q : b), marg[0]);
          return { x: p.cap, title: `${fmt(p.cap - 0.5, 1)} → ${fmt(p.cap, 1)} kWh`, rows: [{ label: "Extra self-sufficiency", value: `${fmt(p.g, 2)} pp/kWh` }] };
        }}
      >
        {({ x, y }) => {
          const bw = Math.max(2, x(0.5) - x(0) - 2);
          return (
            <>
              {marg.map((m) => (
                <rect key={m.cap} x={x(m.cap) - bw} y={y(Math.max(0, m.g))} width={bw} height={Math.max(0, y(0) - y(Math.max(0, m.g)))} rx={1.5} fill={m.cap <= knee.cap ? C.blue : C.ghost} />
              ))}
              <line x1={x(0)} x2={x(25)} y1={y(1)} y2={y(1)} stroke={C.red} strokeWidth={1.5} />
              <text x={x(25) - 2} y={y(1) - 5} textAnchor="end" fontSize={10.5} fill={C.ink}>
                1 pp/kWh threshold
              </text>
            </>
          );
        }}
      </Plot>
      <Plot
        ariaLabel="Battery state of charge over three spring days"
        height={150}
        xDomain={[0, 72]}
        yDomain={[0, 100]}
        xTicks={[0, 12, 24, 36, 48, 60, 72]}
        yTicks={[0, 50, 100]}
        xFmt={(v) => `${v % 24 === 0 ? `day ${v / 24 + 1}` : `${v % 24}h`}`}
        yFmt={(v) => `${v}%`}
        yLabel="state of charge (of usable)"
        hover={(t) => {
          const i = Math.min(71, Math.max(0, Math.round(t)));
          return {
            x: i,
            title: `Day ${Math.floor(i / 24) + 1}, ${i % 24}:00`,
            rows: [
              { label: `Knee (${fmt(knee.cap, 1)} kWh)`, value: `${fmt(traceKnee[i])}%`, color: C.blue, y: traceKnee[i] },
              { label: `2× knee (${fmt(knee.cap * 2, 1)} kWh)`, value: `${fmt(traceBig[i])}%`, color: C.sun, y: traceBig[i] },
            ],
          };
        }}
      >
        {({ x, y }) => (
          <>
            <path d={path(traceBig.map((v, i) => [x(i), y(v)]))} stroke={C.sun} strokeWidth={2} fill="none" />
            <path d={path(traceKnee.map((v, i) => [x(i), y(v)]))} stroke={C.blue} strokeWidth={2} fill="none" />
          </>
        )}
      </Plot>
      <Legend
        items={[
          { label: "Knee-sized battery", color: C.blue },
          { label: "Twice the knee", color: C.sun },
          { label: "Recommended knee", color: C.ink, kind: "dot" },
        ]}
      />
    </Figure>
  );
}
