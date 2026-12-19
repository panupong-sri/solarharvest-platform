"use client";

import { useState } from "react";
import { GAMMA_R } from "@/lib/mounting";
import { ArrowDefs, C, Figure, Illustration, Range, fmt, figureMin } from "./kit";

/* ------------------------------------------------------- workflow diagram */

type Node = { id: string; label: string; sub: string; x: number; y: number };
const NW = 112;
const NH = 46;

const NODES: Node[] = [
  { id: "site", label: "Site map", sub: "point or polygon", x: 8, y: 100 },
  { id: "simple", label: "Simple Cal", sub: "PVGIS yield", x: 184, y: 34 },
  { id: "load", label: "Load", sub: "24 h demand", x: 184, y: 168 },
  { id: "advanced", label: "Advanced Cal", sub: "real equipment", x: 360, y: 34 },
  { id: "battery", label: "Battery", sub: "dispatch sweep", x: 360, y: 168 },
  { id: "financial", label: "Financial", sub: "NPV · IRR · LCOE", x: 520, y: 100 },
];

type Edge = { from: string; to: string; label: string; d: string; lx: number; ly: number };
// labels sit above horizontal edges or beside curves, never inside a node box
const EDGES: Edge[] = [
  { from: "site", to: "simple", label: "location · kWp", d: "M120,123 C152,123 152,57 182,57", lx: 152, ly: 94 },
  { from: "simple", to: "advanced", label: "same site", d: "M296,57 L358,57", lx: 328, ly: 24 },
  { from: "simple", to: "battery", label: "hourly gen", d: "M240,80 C240,132 400,118 414,166", lx: 316, ly: 120 },
  { from: "load", to: "battery", label: "hourly load", d: "M296,191 L358,191", lx: 328, ly: 158 },
  { from: "advanced", to: "financial", label: "annual kWh", d: "M472,57 C504,57 500,123 518,123", lx: 504, ly: 24 },
  { from: "load", to: "financial", label: "self-consumption split", d: "M240,214 C240,262 576,262 576,148", lx: 408, ly: 256 },
];

export function WorkflowDiagram() {
  return (
    <Illustration
      title="Fig. — How the steps feed each other"
      caption="Arrows show the usual route. The site you choose is shared by Simple Cal and Advanced Cal, but each tab keeps its own tilt, mounting and size. Battery and Financial can use the result of either one. The Solar Atlas stands apart: it has its own data and doesn't use your design."
    >
      <svg viewBox="0 0 640 272" style={figureMin(640)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Workflow diagram of SolarHarvest tabs">
        <ArrowDefs id="wf-arrow" color={C.muted} />
        {EDGES.map((e) => (
          <g key={e.from + e.to}>
            <path d={e.d} fill="none" stroke={C.axis} strokeWidth={1.5} markerEnd="url(#wf-arrow)" />
            <text x={e.lx} y={e.ly} textAnchor="middle" fontSize={10} fill={C.muted} className="font-mono">
              <tspan stroke={C.surface} strokeWidth={4} paintOrder="stroke">
                {e.label}
              </tspan>
            </text>
          </g>
        ))}
        {NODES.map((n) => {
          const accent = n.id === "simple" ? C.sun : n.id === "financial" ? C.green : C.blue;
          return (
            <g key={n.id} transform={`translate(${n.x},${n.y})`}>
              <rect width={NW} height={NH} rx={3} fill={C.surface} stroke={C.axis} />
              <rect width={4} height={NH} rx={1} fill={accent} />
              <text x={14} y={19} fontSize={13} fontWeight={600} fill={C.ink}>
                {n.label}
              </text>
              <text x={14} y={35} fontSize={10.5} fill={C.muted}>
                {n.sub}
              </text>
            </g>
          );
        })}
      </svg>
    </Illustration>
  );
}

/* ------------------------------------------------- system-type thermals */

// SAPM coefficients from pvlib TEMPERATURE_MODEL_PARAMETERS['sapm'].
const SAPM = {
  open: { a: -3.47, b: -0.0594, dT: 3 },
  close: { a: -2.98, b: -0.0471, dT: 1 },
};

export function sapmCellTemp(g: number, tAmb: number, wind: number, p: { a: number; b: number; dT: number }) {
  const tMod = g * Math.exp(p.a + p.b * wind) + tAmb;
  return tMod + (g / 1000) * p.dT;
}

/** Mirrors /simulate (Advanced Cal) in backend/app/api/simulation.py: FPV runs the open-rack model with air
 * temperature lowered by fpv_dt (default 5 °C); rooftop uses close-mount. */
const FPV_DT = 5;

function Thermo({ x, y, t }: { x: number; y: number; t: number }) {
  const frac = Math.min(1, Math.max(0, (t - 10) / 70));
  const h = 46;
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x={-4} y={0} width={8} height={h} rx={4} fill={C.surface} stroke={C.axis} />
      <rect x={-2.5} y={h - frac * h + 1} width={5} height={frac * h - 1} rx={2.5} fill={C.red} />
      <circle cx={0} cy={h + 4} r={6.5} fill={C.red} stroke={C.surface} strokeWidth={2} />
    </g>
  );
}

function Airflow({ x, y, len, strength, color }: { x: number; y: number; len: number; strength: number; color: string }) {
  return (
    <g opacity={0.35 + 0.65 * strength}>
      {[0, 1, 2].slice(0, Math.max(1, Math.round(strength * 3))).map((i) => (
        <path
          key={i}
          d={`M${x},${y + i * 7} q${len / 4},-4 ${len / 2},0 t${len / 2},0`}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          markerEnd="url(#st-arrow)"
        />
      ))}
    </g>
  );
}

export function SystemTypesFigure() {
  const [g, setG] = useState(900);
  const [tAmb, setTAmb] = useState(30);
  const [wind, setWind] = useState(2);
  const gamma = GAMMA_R.crystSi;

  const cases = [
    { key: "farm", name: "Solar Farm", sub: "open rack", tc: sapmCellTemp(g, tAmb, wind, SAPM.open) },
    { key: "rooftop", name: "Rooftop", sub: "close mount", tc: sapmCellTemp(g, tAmb, wind, SAPM.close) },
    { key: "fpv", name: "Floating", sub: `open rack, air −${FPV_DT}°C`, tc: sapmCellTemp(g, tAmb - FPV_DT, wind, SAPM.open) },
  ];
  const base = cases[0].tc;

  return (
    <Figure
      title="Fig. — Same sun, three mounts, three cell temperatures"
      controls={
        <>
          <Range label="Irradiance" value={g} min={200} max={1100} step={50} unit=" W/m²" onChange={setG} />
          <Range label="Ambient air" value={tAmb} min={0} max={45} unit="°C" onChange={setTAmb} />
          <Range label="Wind" value={wind} min={0} max={8} step={0.5} digits={1} unit=" m/s" onChange={setWind} />
        </>
      }
      caption={
        <>
          Cell temperature from the SAPM model (pvlib coefficients). Power change uses crystalline-Si γ<sub>P</sub> ={" "}
          −{gamma}%/°C relative to the ground-mount case. This is how Advanced Cal treats each type. Simple Cal uses a fixed temperature
          difference instead. The gap between rooftop and ground mount grows with
          irradiance and shrinks with wind — there is less trapped heat to carry away.
        </>
      }
    >
      <svg viewBox="0 0 640 200" style={figureMin(640)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Cross-sections of ground, rooftop and floating PV with cell temperatures">
        <ArrowDefs id="st-arrow" color={C.blue} />
        {/* ground-mount */}
        <g transform="translate(40,0)">
          <line x1={0} x2={170} y1={150} y2={150} stroke={C.muted} strokeWidth={1.5} />
          <path d="M0,150 l6,6 M20,150 l6,6 M40,150 l6,6 M60,150 l6,6 M80,150 l6,6 M100,150 l6,6 M120,150 l6,6 M140,150 l6,6 M160,150 l6,6" stroke={C.axis} />
          <line x1={40} y1={150} x2={40} y2={112} stroke={C.muted} strokeWidth={2} />
          <line x1={110} y1={150} x2={110} y2={80} stroke={C.muted} strokeWidth={2} />
          <line x1={20} y1={122} x2={130} y2={72} stroke={C.blue} strokeWidth={6} strokeLinecap="round" />
          <Airflow x={20} y={132} len={120} strength={Math.min(1, 0.4 + wind / 6)} color={C.blue} />
        </g>

        {/* rooftop */}
        <g transform="translate(240,0)">
          <path d="M0,150 L85,88 L170,150 z" fill={C.sky} stroke={C.muted} strokeWidth={1.5} />
          <line x1={96} y1={90} x2={160} y2={136} stroke={C.red} strokeWidth={6} strokeLinecap="round" />
          <text x={36} y={176} fontSize={10} fill={C.muted}>
            ~10 cm gap — little airflow
          </text>
        </g>

        {/* floating */}
        <g transform="translate(440,0)">
          <path d="M0,146 q10,-5 20,0 t20,0 t20,0 t20,0 t20,0 t20,0 t20,0 t20,0 t20,0" fill="none" stroke={C.blue} strokeWidth={1.5} />
          <rect x={0} y={148} width={180} height={22} fill={C.sky} />
          <rect x={30} y={134} width={34} height={14} rx={5} fill={C.surface} stroke={C.muted} />
          <rect x={104} y={134} width={34} height={14} rx={5} fill={C.surface} stroke={C.muted} />
          <line x1={24} y1={126} x2={146} y2={104} stroke={C.green} strokeWidth={6} strokeLinecap="round" />
          <line x1={47} y1={134} x2={47} y2={122} stroke={C.muted} strokeWidth={2} />
          <line x1={121} y1={134} x2={121} y2={109} stroke={C.muted} strokeWidth={2} />
          {[40, 80, 120].map((x) => (
            <path key={x} d={`M${x},164 l0,-10`} stroke={C.blue} strokeWidth={1.5} markerEnd="url(#st-arrow)" opacity={0.7} />
          ))}
          <text x={34} y={186} fontSize={10} fill={C.muted}>
            evaporative cooling from below
          </text>
        </g>

        {cases.map((c, i) => {
          const x0 = 40 + i * 200;
          const dP = (c.tc - base) * (-gamma / 100) * 100;
          return (
            <g key={c.key}>
              <text x={x0} y={22} fontSize={13} fontWeight={600} fill={C.ink}>
                {c.name}
              </text>
              <text x={x0} y={37} fontSize={10.5} fill={C.muted}>
                {c.sub}
              </text>
              <Thermo x={x0 + 180} y={14} t={c.tc} />
              <text x={x0 + 166} y={46} textAnchor="end" fontSize={15} fontWeight={600} fill={C.ink} className="font-mono">
                {fmt(c.tc, 0)}°C
              </text>
              <text x={x0 + 166} y={62} textAnchor="end" fontSize={10.5} fill={C.muted} className="font-mono">
                {i === 0 ? "reference" : `${dP >= 0 ? "+" : "−"}${fmt(Math.abs(dP), 1)}% power`}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="px-2 pb-2 text-[11px] text-muted-foreground">
        Hotter cell → lower voltage → less power. Blue arrows: convective or evaporative heat removal.
      </div>
    </Figure>
  );
}

