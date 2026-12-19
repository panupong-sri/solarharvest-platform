"use client";

import { useMemo, useState } from "react";
import { computeSunPosition } from "@/lib/sunPosition";
import { C, Figure, Illustration, Legend, Plot, Range, Segmented, Stat, fmt, linear, path, figureMin } from "./kit";
import { sapmCellTemp } from "./gettingStarted";

/* ============================================================ P50 / P90 */

/** Abramowitz–Stegun 7.1.26 erf approximation (|err| < 1.5e-7). */
function erf(x: number) {
  const s = Math.sign(x);
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
const normCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));
const Z90 = 1.2816;

/** 18 example "historical years": normal quantiles at (i + 0.5)/18, so the
 * strip always shows the distribution's true shape (2 of 18 fall below P90). */
const YEAR_Z = [-1.915, -1.383, -1.085, -0.862, -0.674, -0.508, -0.355, -0.21, -0.07, 0.07, 0.21, 0.355, 0.508, 0.674, 0.862, 1.085, 1.383, 1.915];

export function P50P90Figure() {
  const P50 = 1450;
  const [sigmaPct, setSigmaPct] = useState(6);
  const sigma = (P50 * sigmaPct) / 100;
  const p90 = P50 - Z90 * sigma;
  const xd: [number, number] = [P50 * 0.62, P50 * 1.38];
  const pdf = (x: number) => Math.exp(-0.5 * ((x - P50) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));
  const yMax = 1 / ((P50 * 0.03) * Math.sqrt(2 * Math.PI)); // fixed y so widening is visible
  const xs = Array.from({ length: 241 }, (_, i) => xd[0] + ((xd[1] - xd[0]) * i) / 240);

  return (
    <Figure
      title="Fig. — P50 vs P90 from year-to-year variability"
      controls={<Range label="Inter-annual uncertainty σ" value={sigmaPct} min={3} max={12} step={0.5} digits={1} unit="%" onChange={setSigmaPct} />}
      stats={
        <>
          <Stat label="P50 (median)" value={fmt(P50)} unit=" kWh/kWp" />
          <Stat label="P90 (bankable)" value={fmt(p90)} unit=" kWh/kWp" />
          <Stat label="P90 haircut" value={`−${fmt(Z90 * sigmaPct, 1)}`} unit="%" />
        </>
      }
      caption={
        <>
          Annual yield modeled as a normal distribution around P50. P90 sits 1.28σ below the median, so doubling
          the uncertainty doubles the haircut lenders apply. Dots are example historical years drawn from the same
          distribution — roughly 1 in 10 lands left of the P90 line. The app itself ranks at most 5 real years, so its P90 is a rougher figure than this smooth curve suggests. Hover to read the exceedance probability.
        </>
      }
    >
      <Plot
        ariaLabel="Probability distribution of annual yield with P50 and P90 marked"
        height={230}
        xDomain={xd}
        yDomain={[0, yMax * 1.08]}
        yTicks={[]}
        xLabel="annual specific yield (kWh/kWp)"
        margin={{ t: 14, r: 16, b: 34, l: 16 }}
        hover={(x) => ({
          x,
          title: `${fmt(x)} kWh/kWp`,
          rows: [{ label: "Chance a year beats this", value: `${fmt((1 - normCdf((x - P50) / sigma)) * 100, 0)}%` }],
        })}
      >
        {({ x, y, ih }) => {
          const curve = xs.map((v) => [x(v), y(pdf(v))] as [number, number]);
          const shade = xs.filter((v) => v >= p90).map((v) => [x(v), y(pdf(v))] as [number, number]);
          const area = shade.length
            ? `${path(shade)}L${shade[shade.length - 1][0]},${ih}L${shade[0][0]},${ih}Z`
            : "";
          return (
            <>
              <path d={area} fill={C.blue} opacity={0.12} />
              <path d={path(curve)} fill="none" stroke={C.blue} strokeWidth={2} strokeLinejoin="round" />
              {[
                { v: P50, label: "P50", sub: "50% of years exceed" },
                { v: p90, label: "P90", sub: "90% of years exceed" },
              ].map((m) => (
                <g key={m.label}>
                  <line x1={x(m.v)} x2={x(m.v)} y1={y(pdf(m.v))} y2={ih} stroke={C.ink} strokeWidth={1} />
                  <text x={x(m.v) + (m.label === "P90" ? -6 : 6)} y={Math.max(10, y(pdf(m.v)) - 8)} textAnchor={m.label === "P90" ? "end" : "start"} fontSize={11} fontWeight={600} fill={C.ink}>
                    {m.label}
                  </text>
                </g>
              ))}
              {(() => {
                // beeswarm: stack a dot one row up when it would overlap its left neighbour
                let lastX = -Infinity;
                let row = 0;
                return YEAR_Z.map((z, i) => {
                  const v = P50 + z * sigma;
                  const cx = x(v);
                  row = cx - lastX < 9 ? row + 1 : 0;
                  if (row === 0) lastX = cx;
                  return <circle key={i} cx={cx} cy={ih - 7 - row * 9} r={4} fill={v < p90 ? C.red : C.muted} stroke={C.surface} strokeWidth={2} />;
                });
              })()}
            </>
          );
        }}
      </Plot>
      <Legend
        items={[
          { label: "Probability of each annual yield", color: C.blue },
          { label: "Years ≥ P90 (90% of area)", color: C.blue, kind: "area" },
          { label: "Example year", color: C.muted, kind: "dot" },
          { label: "Year below P90", color: C.red, kind: "dot" },
        ]}
      />
    </Figure>
  );
}

/* ================================================= temperature coefficient */

const TECHS = [
  { key: "crystSi", label: "Crystalline Si", gamma: -0.4, color: C.red },
  { key: "CIS", label: "CIS / CIGS", gamma: -0.38, color: C.sun },
  { key: "CdTe", label: "CdTe", gamma: -0.3, color: C.blue },
  { key: "aSi", label: "Amorphous Si (not in the app)", gamma: -0.2, color: C.green },
];

export function TempCoeffFigure() {
  const [tc, setTc] = useState(55);
  const rel = (g: number, t: number) => 100 * (1 + (g / 100) * (t - 25));
  return (
    <Figure
      title="Fig. — Power vs cell temperature, by technology"
      controls={<Range label="Cell temperature" value={tc} min={-10} max={85} unit="°C" onChange={setTc} />}
      stats={TECHS.map((t) => (
        <Stat key={t.key} label={t.label} value={fmt(rel(t.gamma, tc), 1)} unit="% of STC" />
      ))}
      caption="Straight lines through 100% at 25 °C (STC) with slope γP. A summer rooftop cell at 65 °C loses 16% on crystalline Si but only 8% on amorphous Si — although a-Si starts from a much lower efficiency. Below 25 °C every module beats its nameplate."
    >
      <Plot
        ariaLabel="Relative power versus cell temperature for four PV technologies"
        xDomain={[-10, 85]}
        yDomain={[75, 115]}
        xLabel="cell temperature (°C)"
        yLabel="% of STC power"
        yFmt={(v) => `${v}`}
        hover={(t) => ({
          x: t,
          title: `Tc = ${fmt(t, 0)} °C`,
          rows: TECHS.map((k) => ({ label: k.label, value: `${fmt(rel(k.gamma, t), 1)}%`, color: k.color, y: rel(k.gamma, t) })),
        })}
      >
        {({ x, y, ih }) => (
          <>
            <line x1={x(25)} x2={x(25)} y1={0} y2={ih} stroke={C.axis} strokeWidth={1} />
            <text x={x(25) + 4} y={10} fontSize={10} fill={C.muted}>
              STC 25 °C
            </text>
            <line x1={x(tc)} x2={x(tc)} y1={0} y2={ih} stroke={C.ink} strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
            {TECHS.map((k) => (
              <path key={k.key} d={path([-10, 85].map((t) => [x(t), y(rel(k.gamma, t))]))} stroke={k.color} strokeWidth={2} fill="none" />
            ))}
            {TECHS.map((k) => (
              <circle key={k.key} cx={x(tc)} cy={y(rel(k.gamma, tc))} r={4.5} fill={k.color} stroke={C.surface} strokeWidth={2} />
            ))}
          </>
        )}
      </Plot>
      <Legend items={TECHS.map((t) => ({ label: `${t.label} (${t.gamma}%/°C)`, color: t.color }))} />
    </Figure>
  );
}

/* ======================================================== SAPM cell temp */

export function SapmFigure() {
  const [tAmb, setTAmb] = useState(30);
  const [wind, setWind] = useState(1.5);
  const OPEN = { a: -3.47, b: -0.0594, dT: 3 };
  const CLOSE = { a: -2.98, b: -0.0471, dT: 1 };
  const gs = Array.from({ length: 61 }, (_, i) => i * 20);
  const maxT = sapmCellTemp(1200, 45, 0, CLOSE);
  return (
    <Figure
      title="Fig. — SAPM cell temperature vs irradiance"
      controls={
        <>
          <Range label="Ambient air" value={tAmb} min={-5} max={45} unit="°C" onChange={setTAmb} />
          <Range label="Wind speed" value={wind} min={0} max={10} step={0.5} digits={1} unit=" m/s" onChange={setWind} />
        </>
      }
      stats={
        <>
          <Stat label="Open rack @1000 W/m²" value={fmt(sapmCellTemp(1000, tAmb, wind, OPEN), 1)} unit="°C" />
          <Stat label="Close mount @1000 W/m²" value={fmt(sapmCellTemp(1000, tAmb, wind, CLOSE), 1)} unit="°C" />
          <Stat
            label="Rooftop penalty"
            value={fmt(sapmCellTemp(1000, tAmb, wind, CLOSE) - sapmCellTemp(1000, tAmb, wind, OPEN), 1)}
            unit="°C hotter"
          />
        </>
      }
      caption="Both lines start at ambient temperature when there is no sun and climb linearly with irradiance. The slope is e^(a + b·wind): close-mount's larger a makes it steeper, and wind flattens both. The shaded gap is the rooftop temperature penalty."
    >
      <Plot
        ariaLabel="Cell temperature versus irradiance for open-rack and close-mount modules"
        xDomain={[0, 1200]}
        yDomain={[-5, Math.ceil(maxT / 10) * 10]}
        xLabel="plane-of-array irradiance (W/m²)"
        yLabel="cell temperature (°C)"
        hover={(g) => {
          const o = sapmCellTemp(g, tAmb, wind, OPEN);
          const c = sapmCellTemp(g, tAmb, wind, CLOSE);
          return {
            x: g,
            title: `${fmt(g)} W/m²`,
            rows: [
              { label: "Close mount", value: `${fmt(c, 1)} °C`, color: C.red, y: c },
              { label: "Open rack", value: `${fmt(o, 1)} °C`, color: C.blue, y: o },
            ],
          };
        }}
      >
        {({ x, y }) => {
          const o = gs.map((g) => [x(g), y(sapmCellTemp(g, tAmb, wind, OPEN))] as [number, number]);
          const c = gs.map((g) => [x(g), y(sapmCellTemp(g, tAmb, wind, CLOSE))] as [number, number]);
          const band = `${path(c)}L${[...o].reverse().map(([a, b]) => `${a},${b}`).join("L")}Z`;
          const endO = o[o.length - 1];
          const endC = c[c.length - 1];
          return (
            <>
              <line x1={x(0)} x2={x(1200)} y1={y(tAmb)} y2={y(tAmb)} stroke={C.axis} strokeDasharray="3 3" />
              <text x={x(1200) - 4} y={y(tAmb) + 12} textAnchor="end" fontSize={10} fill={C.muted}>
                ambient {tAmb}°C
              </text>
              <path d={band} fill={C.red} opacity={0.1} />
              <path d={path(o)} stroke={C.blue} strokeWidth={2} fill="none" />
              <path d={path(c)} stroke={C.red} strokeWidth={2} fill="none" />
              <text x={endC[0] - 4} y={endC[1] - 10} textAnchor="end" fontSize={10.5} fill={C.ink} stroke={C.surface} strokeWidth={4} paintOrder="stroke">
                Close mount (rooftop)
              </text>
              <text x={endO[0] - 4} y={endO[1] + 20} textAnchor="end" fontSize={10.5} fill={C.ink} stroke={C.surface} strokeWidth={4} paintOrder="stroke">
                Open rack (ground / FPV)
              </text>
            </>
          );
        }}
      </Plot>
      <Legend
        items={[
          { label: "Close mount", color: C.red },
          { label: "Open rack", color: C.blue },
        ]}
      />
    </Figure>
  );
}

/* ====================================================== single-diode I-V */

/** Representative 72-cell mono module (≈390 W) in CEC/De Soto form. Illustrative
 * parameters, not a specific CEC database entry. */
const MOD = {
  IL_ref: 10.2,
  I0_ref: 4.6e-10,
  Rs: 0.35,
  Rsh_ref: 400,
  a_ref: 2.035,
  alpha_sc: 0.0041, // A/K
  Eg_ref: 1.121, // eV
  dEgdT: -0.0002677,
  area: 1.94, // m²
};
const K_EV = 8.617333e-5;
const T_REF = 298.15;

function desoto(G: number, tc: number) {
  const Tk = tc + 273.15;
  const IL = (G / 1000) * (MOD.IL_ref + MOD.alpha_sc * (Tk - T_REF));
  const Eg = MOD.Eg_ref * (1 + MOD.dEgdT * (Tk - T_REF));
  const I0 = MOD.I0_ref * (Tk / T_REF) ** 3 * Math.exp(MOD.Eg_ref / (K_EV * T_REF) - Eg / (K_EV * Tk));
  const a = (MOD.a_ref * Tk) / T_REF;
  const Rsh = (MOD.Rsh_ref * 1000) / Math.max(G, 1);
  return { IL, I0, a, Rs: MOD.Rs, Rsh };
}

type SD = ReturnType<typeof desoto>;

/** Solve the implicit single-diode equation for I at a given V (Newton; the
 * residual is concave-decreasing in I so starting at I_L converges monotonically). */
function currentAt(V: number, p: SD): number {
  let I = p.IL;
  for (let k = 0; k < 80; k++) {
    const e = Math.exp((V + I * p.Rs) / p.a);
    const f = p.IL - p.I0 * (e - 1) - (V + I * p.Rs) / p.Rsh - I;
    const df = (-p.I0 * p.Rs * e) / p.a - p.Rs / p.Rsh - 1;
    const step = f / df;
    I -= step;
    if (Math.abs(step) < 1e-9) break;
  }
  return I;
}

function vocOf(p: SD): number {
  let lo = 0;
  let hi = 120;
  for (let k = 0; k < 70; k++) {
    const m = (lo + hi) / 2;
    const f = p.IL - p.I0 * (Math.exp(m / p.a) - 1) - m / p.Rsh;
    if (f > 0) lo = m;
    else hi = m;
  }
  return lo;
}

function ivCurve(G: number, tc: number) {
  const p = desoto(G, tc);
  const voc = vocOf(p);
  const pts: { v: number; i: number; p: number }[] = [];
  const n = 160;
  for (let k = 0; k <= n; k++) {
    const v = (voc * k) / n;
    const i = Math.max(0, currentAt(v, p));
    pts.push({ v, i, p: v * i });
  }
  const mpp = pts.reduce((b, q) => (q.p > b.p ? q : b), pts[0]);
  const isc = pts[0].i;
  return { pts, voc, isc, mpp, ff: mpp.p / (isc * voc || 1), eff: (mpp.p / (G * MOD.area)) * 100 };
}

const STC_CURVE = ivCurve(1000, 25);

export function IVCurveFigure() {
  const [G, setG] = useState(1000);
  const [tc, setTc] = useState(25);
  const cur = useMemo(() => ivCurve(G, tc), [G, tc]);
  const xd: [number, number] = [0, 58];
  const nearest = (c: typeof cur, v: number) => c.pts.reduce((b, q) => (Math.abs(q.v - v) < Math.abs(b.v - v) ? q : b), c.pts[0]);
  const hoverFor = (kind: "i" | "p") => (v: number) => {
    const q = v <= cur.voc ? nearest(cur, v) : null;
    const s = v <= STC_CURVE.voc ? nearest(STC_CURVE, v) : null;
    return {
      x: v,
      title: `V = ${fmt(v, 1)} V`,
      rows: [
        q
          ? { label: "Current conditions", value: kind === "i" ? `${fmt(q.i, 2)} A` : `${fmt(q.p, 0)} W`, color: C.sun, y: q[kind] }
          : { label: "Current conditions", value: "past Voc" },
        s ? { label: "STC reference", value: kind === "i" ? `${fmt(s.i, 2)} A` : `${fmt(s.p, 0)} W`, color: C.ghost, y: s[kind] } : { label: "STC reference", value: "past Voc" },
      ],
    };
  };

  return (
    <Figure
      title="Fig. — Live single-diode solve: I-V and P-V curves"
      controls={
        <>
          <Range label="Irradiance G" value={G} min={100} max={1200} step={50} unit=" W/m²" onChange={setG} />
          <Range label="Cell temperature Tc" value={tc} min={-10} max={80} unit="°C" onChange={setTc} />
        </>
      }
      stats={
        <>
          <Stat label="Isc" value={fmt(cur.isc, 2)} unit=" A" />
          <Stat label="Voc" value={fmt(cur.voc, 1)} unit=" V" />
          <Stat label="Pmp" value={fmt(cur.mpp.p, 0)} unit=" W" hint={`${cur.mpp.p >= STC_CURVE.mpp.p ? "+" : ""}${fmt((cur.mpp.p / STC_CURVE.mpp.p - 1) * 100, 1)}% vs STC`} />
          <Stat label="Vmp / Imp" value={`${fmt(cur.mpp.v, 1)} / ${fmt(cur.mpp.i, 2)}`} />
          <Stat label="Fill factor" value={fmt(cur.ff * 100, 1)} unit="%" />
          <Stat label="Efficiency" value={fmt(cur.eff, 1)} unit="%" />
        </>
      }
      caption={
        <>
          Each curve is the single-diode equation solved at 160 voltages with De Soto temperature/irradiance
          adjustments (representative 72-cell mono module, ≈{fmt(STC_CURVE.mpp.p, 0)} W at STC). Irradiance mostly
          scales current (I<sub>L</sub> ∝ G); temperature mostly moves voltage, because I<sub>0</sub> grows
          exponentially with T<sub>c</sub>. The dot is the maximum power point the inverter&rsquo;s MPPT tracks.
        </>
      }
    >
      <Plot
        ariaLabel="Current versus voltage curve"
        height={200}
        xDomain={xd}
        yDomain={[0, 13]}
        xLabel="voltage (V)"
        yLabel="current (A)"
        hover={hoverFor("i")}
      >
        {({ x, y }) => (
          <>
            <path d={path(STC_CURVE.pts.map((q) => [x(q.v), y(q.i)]))} stroke={C.ghost} strokeWidth={2} fill="none" strokeDasharray="4 3" />
            <path d={path(cur.pts.map((q) => [x(q.v), y(q.i)]))} stroke={C.sun} strokeWidth={2} fill="none" />
            <rect x={x(0)} y={y(cur.mpp.i)} width={x(cur.mpp.v) - x(0)} height={y(0) - y(cur.mpp.i)} fill={C.sun} opacity={0.08} />
            <circle cx={x(cur.mpp.v)} cy={y(cur.mpp.i)} r={5} fill={C.sun} stroke={C.surface} strokeWidth={2} />
            <text x={x(cur.mpp.v) + 8} y={y(cur.mpp.i) - 6} fontSize={10.5} fill={C.ink}>
              MPP
            </text>
          </>
        )}
      </Plot>
      <Plot ariaLabel="Power versus voltage curve" height={180} xDomain={xd} yDomain={[0, 480]} xLabel="voltage (V)" yLabel="power (W)" hover={hoverFor("p")}>
        {({ x, y }) => (
          <>
            <path d={path(STC_CURVE.pts.map((q) => [x(q.v), y(q.p)]))} stroke={C.ghost} strokeWidth={2} fill="none" strokeDasharray="4 3" />
            <path d={path(cur.pts.map((q) => [x(q.v), y(q.p)]))} stroke={C.sun} strokeWidth={2} fill="none" />
            <line x1={x(cur.mpp.v)} x2={x(cur.mpp.v)} y1={y(cur.mpp.p)} y2={y(0)} stroke={C.sun} strokeWidth={1} strokeDasharray="2 2" />
            <circle cx={x(cur.mpp.v)} cy={y(cur.mpp.p)} r={5} fill={C.sun} stroke={C.surface} strokeWidth={2} />
            <text x={x(cur.mpp.v) + 8} y={y(cur.mpp.p) - 6} fontSize={10.5} fill={C.ink} className="font-mono">
              {fmt(cur.mpp.p, 0)} W
            </text>
          </>
        )}
      </Plot>
      <Legend
        items={[
          { label: "At selected G and Tc", color: C.sun },
          { label: "STC reference (1000 W/m², 25 °C)", color: C.ghost, kind: "dash" },
        ]}
      />
    </Figure>
  );
}

/* ======================================================== model chain */

const CHAIN = [
  { step: "Weather", fn: "TMY: GHI · DNI · DHI · T · wind" },
  { step: "Sun position", fn: "solarposition.get_solarposition" },
  { step: "POA irradiance", fn: "irradiance.get_total_irradiance (Hay-Davies)" },
  { step: "Cell temperature", fn: "temperature.sapm_cell" },
  { step: "Diode params", fn: "pvsystem.calcparams_cec" },
  { step: "DC power", fn: "pvsystem.singlediode → MPP" },
  { step: "AC power", fn: "inverter.sandia (CEC) or pvwatts (custom)" },
  { step: "Σ 8760 h", fn: "annual kWh" },
];

export function ModelChainDiagram() {
  return (
    <Illustration
      title="Fig. — The Advanced Cal tab's model chain, one hour at a time"
      caption="Steps 2–7 are each one pvlib call, repeated for every one of the 8,760 hours in the typical year, then summed. Glass reflection is taken off between steps 3 and 5. Dual-axis trackers use a simpler sky model and skip reflection. Temperature enters twice: once to set the cell temperature, then again through the diode parameters."
    >
      <ol className="flex flex-wrap items-stretch gap-y-2 text-xs">
        {CHAIN.map((c, i) => (
          <li key={c.step} className="flex items-center">
            <div className={`border px-2.5 py-1.5 ${i === CHAIN.length - 1 ? "border-positive/40 bg-positive/5" : "border-paper-200 bg-paper-50"}`}>
              <div className="font-medium text-ink-900">
                <span className="mr-1 font-mono text-[10px] text-blueprint-600">{i + 1}</span>
                {c.step}
              </div>
              <div className="font-mono text-[10px] text-muted-foreground">{c.fn}</div>
            </div>
            {i < CHAIN.length - 1 && (
              <svg width="18" height="12" viewBox="0 0 18 12" className="mx-0.5 shrink-0" aria-hidden>
                <path d="M1 6h13M10 2l4 4-4 4" fill="none" stroke={C.muted} strokeWidth={1.5} />
              </svg>
            )}
          </li>
        ))}
      </ol>
    </Illustration>
  );
}

/* ====================================================== horizon shading */

const DATES = [
  { key: "jun", label: "21 Jun", date: new Date(Date.UTC(2026, 5, 21)), color: C.sun },
  { key: "mar", label: "20 Mar / 23 Sep", date: new Date(Date.UTC(2026, 2, 20)), color: C.green },
  { key: "dec", label: "21 Dec", date: new Date(Date.UTC(2026, 11, 21)), color: C.blue },
];

/** Mock skyline: a ridge to the south-west, lower hills south-east, plus a
 * low general horizon — scaled by the "ridge height" slider. */
function horizonDeg(az: number, h: number) {
  const g = (c: number, w: number) => Math.exp(-(((az - c) / w) ** 2));
  return h * (0.08 + 0.5 * g(140, 26) + 1.0 * g(212, 30) + 0.45 * g(262, 18));
}

/** Meinel clear-sky DNI — only used as a weight for "how much beam energy is lost". */
function dni(alt: number) {
  if (alt <= 0) return 0;
  const am = 1 / Math.sin((alt * Math.PI) / 180);
  return 1353 * Math.pow(0.7, Math.pow(am, 0.678));
}

export function HorizonFigure() {
  const [lat, setLat] = useState(45);
  const [ridge, setRidge] = useState(18);

  const paths = useMemo(
    () =>
      DATES.map((d) => {
        const pts: { az: number; alt: number; blocked: boolean }[] = [];
        let tot = 0;
        let lost = 0;
        for (let hr = 0; hr <= 24; hr += 0.05) {
          const s = computeSunPosition(lat, hr, d.date);
          if (s.altitudeDeg <= 0) continue;
          const blocked = s.altitudeDeg < horizonDeg(s.azimuthCompassDeg, ridge);
          const w = dni(s.altitudeDeg);
          tot += w;
          if (blocked) lost += w;
          pts.push({ az: s.azimuthCompassDeg, alt: s.altitudeDeg, blocked });
        }
        return { ...d, pts, lostPct: tot ? (lost / tot) * 100 : 0 };
      }),
    [lat, ridge]
  );

  const azs = Array.from({ length: 271 }, (_, i) => 45 + i);
  const compass: Record<number, string> = { 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };

  return (
    <Figure
      title="Fig. — Sun paths against a terrain horizon"
      controls={
        <>
          <Range label="Latitude" value={lat} min={25} max={65} unit="° N" onChange={setLat} />
          <Range label="Ridge height" value={ridge} min={0} max={30} unit="°" onChange={setRidge} />
        </>
      }
      stats={paths.map((p) => (
        <Stat key={p.key} label={`Beam lost · ${p.label}`} value={fmt(p.lostPct, 0)} unit="%" />
      ))}
      caption="Sun paths from the same solar-position code used by the 3D layout view; the skyline is a mock ridge to the south-west. Where a path dips below the skyline (grey dashes) direct beam is zeroed, which is what PVGIS does with its DEM-derived horizon. Winter loses the most because the sun never climbs above the ridge. 'Beam lost' is weighted by clear-sky direct irradiance, not just hours."
    >
      <Plot
        ariaLabel="Sun elevation versus azimuth for three dates, with a terrain horizon"
        height={260}
        xDomain={[45, 315]}
        yDomain={[0, 90]}
        xTicks={[45, 90, 135, 180, 225, 270, 315]}
        yTicks={[0, 30, 60, 90]}
        xFmt={(v) => compass[v] ?? `${v}`}
        yFmt={(v) => `${v}°`}
        yLabel="sun elevation"
        xLabel="compass direction (azimuth)"
        hover={(az) => ({
          x: az,
          title: `Azimuth ${fmt(az)}°`,
          rows: [
            { label: "Skyline", value: `${fmt(horizonDeg(az, ridge), 1)}°` },
            ...paths.flatMap((p) => {
              const q = p.pts.reduce<(typeof p.pts)[number] | null>((b, c) => (!b || Math.abs(c.az - az) < Math.abs(b.az - az) ? c : b), null);
              if (!q || Math.abs(q.az - az) > 3) return [];
              return [{ label: `${p.label}${q.blocked ? " (blocked)" : ""}`, value: `${fmt(q.alt, 1)}°`, color: p.color, y: q.alt }];
            }),
          ],
        })}
      >
        {({ x, y, ih }) => {
          const sky = azs.map((a) => [x(a), y(horizonDeg(a, ridge))] as [number, number]);
          return (
            <>
              <path d={`${path(sky)}L${x(315)},${ih}L${x(45)},${ih}Z`} fill="#8c9aab" opacity={0.28} />
              <path d={path(sky)} stroke="#6f7d8f" strokeWidth={1.5} fill="none" />
              {paths.map((p) => {
                // split into runs of equal blocked-state so each run is one path
                const runs: { blocked: boolean; pts: [number, number][] }[] = [];
                for (const q of p.pts) {
                  if (q.az < 45 || q.az > 315) continue;
                  const last = runs[runs.length - 1];
                  const pt: [number, number] = [x(q.az), y(q.alt)];
                  if (!last || last.blocked !== q.blocked) {
                    if (last) last.pts.push(pt);
                    runs.push({ blocked: q.blocked, pts: [pt] });
                  } else last.pts.push(pt);
                }
                const noon = p.pts.reduce((b, q) => (q.alt > b.alt ? q : b), p.pts[0]);
                return (
                  <g key={p.key}>
                    {runs.map((r, i) => (
                      <path
                        key={i}
                        d={path(r.pts)}
                        fill="none"
                        stroke={r.blocked ? "#6f7d8f" : p.color}
                        strokeWidth={2}
                        strokeDasharray={r.blocked ? "3 3" : undefined}
                        strokeLinecap="round"
                      />
                    ))}
                    {noon && (
                      <text x={x(noon.az)} y={y(noon.alt) - 7} textAnchor="middle" fontSize={10.5} fill={C.ink}>
                        {p.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          );
        }}
      </Plot>
      <Legend
        items={[
          ...DATES.map((d) => ({ label: d.label, color: d.color })),
          { label: "Sun behind terrain", color: "#6f7d8f", kind: "dash" as const },
          { label: "Terrain (mock skyline)", color: "#8c9aab", kind: "area" as const },
        ]}
      />
    </Figure>
  );
}

/* ==================================================== PR loss waterfall */

type MountKey = "farm" | "rooftop" | "fpv";
const LOSSES: { label: string; pct: Record<MountKey, number>; simulated: boolean }[] = [
  { label: "Reflection", pct: { farm: 3.0, rooftop: 3.0, fpv: 3.0 }, simulated: true },
  { label: "Low light", pct: { farm: 1.0, rooftop: 1.0, fpv: 1.0 }, simulated: true },
  { label: "Heat", pct: { farm: 6.0, rooftop: 9.0, fpv: 4.0 }, simulated: true },
  { label: "Inverter conversion", pct: { farm: 2.5, rooftop: 2.5, fpv: 2.5 }, simulated: true },
  { label: "Inverter clipping", pct: { farm: 0.5, rooftop: 0.5, fpv: 0.5 }, simulated: true },
  { label: "Row shading", pct: { farm: 1.0, rooftop: 1.0, fpv: 1.0 }, simulated: true },
  { label: "Dirt", pct: { farm: 2.0, rooftop: 2.5, fpv: 1.5 }, simulated: false },
  { label: "Wiring and mismatch", pct: { farm: 2.5, rooftop: 2.5, fpv: 3.0 }, simulated: false },
];

function lossSteps(mount: MountKey) {
  const out: { label: string; from: number; to: number; pct: number; simulated: boolean }[] = [];
  let level = 100;
  for (const l of LOSSES) {
    const from = level;
    level *= 1 - l.pct[mount] / 100;
    out.push({ label: l.label, from, to: level, pct: l.pct[mount], simulated: l.simulated });
  }
  return out;
}

export function LossWaterfallFigure() {
  const [mount, setMount] = useState<MountKey>("farm");
  const [irr, setIrr] = useState(1800);

  const steps = lossSteps(mount);
  const pr = steps[steps.length - 1].to;
  const simulatedPr = steps.findLast((s) => s.simulated)!.to;
  const yieldKwh = (irr * pr) / 100;

  const W = 640;
  const L = 170;
  const rowH = 26;
  const rows = steps.length + 2;
  const H = rows * rowH + 26;
  const x = linear(0, 100, L, W - 60);

  return (
    <Figure
      title="Fig. — Where the performance ratio goes"
      controls={
        <>
          <Segmented
            label="System type"
            value={mount}
            onChange={setMount}
            options={[
              { value: "farm", label: "Solar Farm" },
              { value: "rooftop", label: "Rooftop" },
              { value: "fpv", label: "Floating" },
            ]}
          />
          <Range label="POA irradiation" value={irr} min={900} max={2600} step={50} unit=" kWh/m²·yr" onChange={setIrr} />
        </>
      }
      stats={
        <>
          <Stat label="Performance ratio" value={fmt(pr, 1)} unit="%" hint="every loss" />
          <Stat label="As Advanced Cal sees it" value={fmt(simulatedPr, 1)} unit="%" hint="simulated losses only" />
          <Stat label="Specific yield" value={fmt(yieldKwh)} unit=" kWh/kWp" hint="= irradiation × PR" />
          <Stat label="Capacity factor" value={fmt((yieldKwh / 8760) * 100, 1)} unit="%" hint="= yield ÷ 8760 h" />
          <Stat label="Daily average (per kWp)" value={fmt(yieldKwh / 365, 2)} unit=" kWh" />
        </>
      }
      caption="Illustrative numbers, not your design. Red bars are the losses the Advanced Cal tab simulates, in the order of its own loss chart. Grey bars are real losses it leaves out, so a built system delivers less than Advanced Cal shows. Each loss applies to what the one before it left. On 1 kWp, 1 kWh/m² of sunlight ideally gives 1 kWh, so specific yield is irradiation × performance ratio."
    >
      <svg viewBox={`0 0 ${W} ${H}`} style={figureMin(W)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Waterfall of losses from ideal output to performance ratio">
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={x(v)} x2={x(v)} y1={4} y2={H - 22} stroke={C.grid} />
            <text x={x(v)} y={H - 8} textAnchor="middle" fontSize={10.5} fill={C.muted} className="font-mono">
              {v}%
            </text>
          </g>
        ))}
        {[
          { label: "Ideal STC output", from: 0, to: 100, kind: "start" as const, pct: 0, simulated: true },
          ...steps.map((s) => ({ ...s, kind: "loss" as const })),
          { label: "Delivered (PR)", from: 0, to: pr, kind: "end" as const, pct: 0, simulated: true },
        ].map((r, i) => {
          const yy = 6 + i * rowH;
          const x0 = x(Math.min(r.from, r.to));
          const w = Math.max(2, Math.abs(x(r.to) - x(r.from)));
          const fill = r.kind === "start" ? C.blue : r.kind === "end" ? C.green : r.simulated ? C.red : C.muted;
          return (
            <g key={r.label}>
              <text x={L - 10} y={yy + 11} textAnchor="end" fontSize={11} fill={r.kind === "loss" ? C.muted : C.ink} fontWeight={r.kind === "loss" ? 400 : 600}>
                {r.label}
              </text>
              <rect x={x0} y={yy + 2} width={w} height={16} rx={3} fill={fill} opacity={r.kind === "loss" ? 0.75 : 1} />
              {r.kind === "loss" && i < steps.length + 1 && (
                <line x1={x(r.to)} x2={x(r.to)} y1={yy + 18} y2={yy + rowH + 2} stroke={C.muted} strokeDasharray="2 2" />
              )}
              <text x={x(Math.max(r.from, r.to)) + 6} y={yy + 14} fontSize={10.5} fill={C.ink} className="font-mono">
                {r.kind === "loss" ? `−${fmt(r.pct, 1)}%` : `${fmt(r.to, 1)}%`}
              </text>
            </g>
          );
        })}
      </svg>
      <Legend
        items={[
          { label: "Simulated by the Advanced Cal tab", color: C.red, kind: "bar" },
          { label: "Real, but not simulated", color: C.muted, kind: "bar" },
        ]}
      />
    </Figure>
  );
}
