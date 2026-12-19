"use client";

import { useMemo, useState } from "react";
import { hoverEnd } from "@/lib/pointer";
import { BAT_CHEM } from "@/lib/battery";
import { CAPEX_DEFS, capexCalc, capexPresetRates, type ScaleTier, type SystemType } from "@/lib/capex";
import { calculateFinancial, type FinancialInputs } from "@/lib/financial";
import { C, Figure, Legend, Plot, Range, Segmented, Stat, fmt, linear, path, figureMin } from "./kit";

/** Demo system shared by the financial figures: 10 kWp, 1,450 kWh/kWp. */
const DEMO_KWP = 10;
const DEMO_KWH = 14_500;

function demoInputs(costPerW: number, tariff: number, discountPct: number): FinancialInputs {
  return {
    baseKwh: DEMO_KWH,
    peakpower: DEMO_KWP,
    cost: costPerW * DEMO_KWP * 1000,
    subsidy: 0,
    tariff,
    escalationPct: 2,
    degradationPct: 0.5,
    discountPct,
    om: 15,
    lifeYears: 25,
  };
}

const money = (v: number) => `${v < 0 ? "−" : ""}$${fmt(Math.abs(v))}`;
const kMoney = (v: number) => (v === 0 ? "$0" : `${v < 0 ? "−" : ""}$${fmt(Math.abs(v) / 1000, Math.abs(v) < 10000 ? 1 : 0)}k`);

/* ============================================================== LCOE */

export function LcoeFigure() {
  const [disc, setDisc] = useState(6);
  const [costW, setCostW] = useState(1.1);
  const r = calculateFinancial(demoInputs(costW, 0.2, disc));
  const pv = r.rows.map((row, i) => ({ year: row.year, gen: row.gen, disc: row.gen / Math.pow(1 + disc / 100, i + 1), om: row.om }));
  const totGen = pv.reduce((a, p) => a + p.gen, 0);
  const totDisc = pv.reduce((a, p) => a + p.disc, 0);
  const totOm = pv.reduce((a, p) => a + p.om, 0);
  const naive = (costW * DEMO_KWP * 1000 + totOm) / totGen;

  return (
    <Figure
      title="Fig. — What discounting does to the kWh in the denominator"
      controls={
        <>
          <Range label="Discount rate r" value={disc} min={0} max={12} step={0.5} digits={1} unit="%" onChange={setDisc} />
          <Range label="System cost" value={costW} min={0.5} max={2.5} step={0.05} digits={2} unit=" $/W" onChange={setCostW} />
        </>
      }
      stats={
        <>
          <Stat label="LCOE" value={r.lcoe != null ? `$${fmt(r.lcoe, 3)}` : "—"} unit="/kWh" hint="calculateFinancial()" />
          <Stat label="Undiscounted cost ÷ kWh" value={`$${fmt(naive, 3)}`} unit="/kWh" hint="r = 0 equivalent" />
          <Stat label="Lifetime energy" value={fmt(totGen / 1000, 0)} unit=" MWh" />
          <Stat label="…in present-value kWh" value={fmt(totDisc / 1000, 0)} unit=" MWh" hint={`${fmt((totDisc / totGen) * 100, 0)}% of nominal`} />
        </>
      }
      caption={`Demo: ${DEMO_KWP} kWp, ${fmt(DEMO_KWH)} kWh in year 1, 0.5%/yr degradation, $15/kWp/yr O&M rising 2.5% a year. Grey bars are the energy actually produced; blue bars are the same kWh after dividing by (1+r)^n. Because the capital cost is all paid on day one while the energy trickles in over 25 years, a higher discount rate shrinks the denominator and raises LCOE — the same system gets more expensive per kWh when money is expensive.`}
    >
      <Plot
        ariaLabel="Annual energy nominal versus discounted over 25 years"
        height={220}
        xDomain={[0.3, 25.7]}
        yDomain={[0, 16]}
        xTicks={[1, 5, 10, 15, 20, 25]}
        yLabel="MWh per year"
        xLabel="project year"
        hover={(yr) => {
          const p = pv[Math.min(24, Math.max(0, Math.round(yr) - 1))];
          return {
            x: p.year,
            title: `Year ${p.year}`,
            rows: [
              { label: "Produced", value: `${fmt(p.gen)} kWh`, color: C.ghost },
              { label: "Present value", value: `${fmt(p.disc)} kWh`, color: C.blue },
              { label: "Discount factor", value: fmt(1 / Math.pow(1 + disc / 100, p.year), 3) },
            ],
          };
        }}
      >
        {({ x, y }) => {
          const bw = Math.min(16, x(1) - x(0) - 4);
          return (
            <>
              {pv.map((p) => (
                <g key={p.year}>
                  <rect x={x(p.year) - bw / 2} y={y(p.gen / 1000)} width={bw} height={y(0) - y(p.gen / 1000)} rx={2} fill={C.ghost} opacity={0.55} />
                  <rect x={x(p.year) - bw / 2} y={y(p.disc / 1000)} width={bw} height={y(0) - y(p.disc / 1000)} rx={2} fill={C.blue} />
                </g>
              ))}
            </>
          );
        }}
      </Plot>
      <Legend
        items={[
          { label: "Energy produced (nominal)", color: C.ghost, kind: "area" },
          { label: "Same energy, discounted to today", color: C.blue, kind: "bar" },
        ]}
      />
    </Figure>
  );
}

/* ============================================================== LCOS */

export function LcosFigure() {
  const [price, setPrice] = useState(250);
  const [buy, setBuy] = useState(0.25);
  const [fit, setFit] = useState(0.05);
  const spread = buy - fit;
  const chems = (["LFP", "NMC", "VRLA"] as const).map((k) => {
    const c = BAT_CHEM[k];
    return { key: k, label: c.label, lcos: price / ((c.dod / 100) * c.cycles), c };
  });
  const xMax = Math.max(spread, ...chems.map((c) => c.lcos)) * 1.18;
  const W = 640;
  const L = 130;
  const x = linear(0, xMax, L, W - 96);
  const rowH = 34;
  const top = 22;
  const H = chems.length * rowH + 40 + top;

  return (
    <Figure
      title="Fig. — LCOS by chemistry vs the tariff spread it must beat"
      controls={
        <>
          <Range label="Battery price" value={price} min={100} max={600} step={10} unit=" $/kWh" onChange={setPrice} />
          <Range label="Grid buy price" value={buy} min={0.08} max={0.5} step={0.01} digits={2} unit=" $/kWh" onChange={setBuy} />
          <Range label="Feed-in tariff" value={fit} min={0} max={0.2} step={0.01} digits={2} unit=" $/kWh" onChange={setFit} />
        </>
      }
      caption="LCOS = price ÷ (DoD × cycle life), the same formula the Battery tab uses. Storing a kWh instead of exporting it earns the buy price minus the feed-in tariff; a chemistry whose bar ends right of the red line loses money on every cycle. Same $/kWh price applied to all three so the difference is purely DoD × cycle life."
    >
      <svg viewBox={`0 0 ${W} ${H}`} style={figureMin(W)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Levelized cost of storage by chemistry compared with tariff spread">
        {[0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]
            .filter((v) => v <= xMax)
            .map((v) => (
              <g key={v}>
                <line x1={x(v)} x2={x(v)} y1={top} y2={H - 26} stroke={C.grid} />
                <text x={x(v)} y={H - 10} textAnchor="middle" fontSize={10.5} fill={C.muted} className="font-mono">
                  ${v.toFixed(2)}
                </text>
              </g>
            ))}
        <line x1={x(spread)} x2={x(spread)} y1={top - 4} y2={H - 26} stroke={C.red} strokeWidth={2} />
        <text x={x(spread)} y={top - 9} textAnchor="middle" fontSize={10.5} fill={C.ink}>
          buy − feed-in spread ${fmt(spread, 2)}
        </text>
        {chems.map((c, i) => {
          const yy = top + 4 + i * rowH;
          const ok = c.lcos <= spread;
          return (
            <g key={c.key}>
              <text x={L - 10} y={yy + 11} textAnchor="end" fontSize={11} fontWeight={600} fill={C.ink}>
                {c.label}
              </text>
              <text x={L - 10} y={yy + 24} textAnchor="end" fontSize={9.5} fill={C.muted}>
                {c.c.dod}% DoD · {fmt(c.c.cycles)} cycles
              </text>
              <rect x={x(0)} y={yy + 2} width={Math.max(2, x(c.lcos) - x(0))} height={20} rx={3} fill={ok ? C.green : C.muted} />
              <text x={x(c.lcos) + 6} y={yy + 16} fontSize={10.5} fill={C.ink} className="font-mono" stroke={C.surface} strokeWidth={4} paintOrder="stroke">
                ${fmt(c.lcos, 3)} {ok ? "✓ pays" : "✗ loses"}
              </text>
            </g>
          );
        })}
      </svg>
      <Legend
        items={[
          { label: "LCOS below spread (profitable per cycle)", color: C.green, kind: "bar" },
          { label: "LCOS above spread", color: C.muted, kind: "bar" },
          { label: "Buy − feed-in spread", color: C.red },
        ]}
      />
    </Figure>
  );
}

/* ========================================================== NPV & IRR */

export function NpvIrrFigure() {
  const [costW, setCostW] = useState(1.1);
  const [tariff, setTariff] = useState(0.15);
  const base = calculateFinancial(demoInputs(costW, tariff, 6));
  const curve = useMemo(() => {
    const out: { r: number; npv: number }[] = [];
    for (let r = 0; r <= 25; r += 0.25) out.push({ r, npv: calculateFinancial(demoInputs(costW, tariff, r)).npv });
    return out;
  }, [costW, tariff]);
  const irrPct = base.irr != null ? base.irr * 100 : null;
  const lo = Math.min(...curve.map((c) => c.npv), 0);
  const hi = Math.max(...curve.map((c) => c.npv), 0);
  const pad = (hi - lo) * 0.1 || 1000;

  return (
    <Figure
      title="Fig. — NPV as a function of discount rate; IRR is where it hits zero"
      controls={
        <>
          <Range label="System cost" value={costW} min={0.5} max={2.5} step={0.05} digits={2} unit=" $/W" onChange={setCostW} />
          <Range label="Electricity tariff" value={tariff} min={0.06} max={0.35} step={0.01} digits={2} unit=" $/kWh" onChange={setTariff} />
        </>
      }
      stats={
        <>
          <Stat label="Upfront cost C₀" value={money(costW * DEMO_KWP * 1000)} />
          <Stat label="NPV @ 6%" value={money(base.npv)} hint={base.npv >= 0 ? "creates value" : "destroys value"} />
          <Stat label="IRR" value={irrPct != null ? fmt(irrPct, 1) : "—"} unit={irrPct != null ? "%" : ""} hint="calcIRR() Newton-Raphson" />
        </>
      }
      caption={`Every point re-runs calculateFinancial() for the demo ${DEMO_KWP} kWp system with a different discount rate. At r = 0 NPV is just the sum of all cash flows; as r rises, distant revenue counts for less and the curve falls. The crossing is the IRR — the highest cost of capital the project can bear and still break even. Raise the cost or cut the tariff and watch the crossing slide left.`}
    >
      <Plot
        ariaLabel="Net present value versus discount rate"
        height={240}
        margin={{ t: 12, r: 16, b: 34, l: 56 }}
        xDomain={[0, 25]}
        yDomain={[lo - pad, hi + pad]}
        xFmt={(v) => `${v}%`}
        yFmt={kMoney}
        xLabel="discount rate r"
        yLabel="NPV"
        hover={(rr) => {
          const p = curve.reduce((b, q) => (Math.abs(q.r - rr) < Math.abs(b.r - rr) ? q : b), curve[0]);
          return { x: p.r, title: `r = ${fmt(p.r, 2)}%`, rows: [{ label: "NPV", value: money(p.npv), color: C.blue, y: p.npv }] };
        }}
      >
        {({ x, y, iw }) => {
          const pos = curve.filter((c) => c.npv >= 0);
          return (
            <>
              <line x1={0} x2={iw} y1={y(0)} y2={y(0)} stroke={C.ink} strokeWidth={1} opacity={0.6} />
              {pos.length > 1 && <path d={`${path(pos.map((c) => [x(c.r), y(c.npv)]))}L${x(pos[pos.length - 1].r)},${y(0)}L${x(0)},${y(0)}Z`} fill={C.green} opacity={0.12} />}
              <path d={path(curve.map((c) => [x(c.r), y(c.npv)]))} stroke={C.blue} strokeWidth={2} fill="none" />
              <line x1={x(6)} x2={x(6)} y1={y(0)} y2={y(base.npv)} stroke={C.muted} strokeDasharray="2 2" />
              <circle cx={x(6)} cy={y(base.npv)} r={4.5} fill={C.blue} stroke={C.surface} strokeWidth={2} />
              <text x={x(6) + 7} y={y(base.npv) - 6} fontSize={10.5} fill={C.ink}>
                NPV @ 6%
              </text>
              {irrPct != null && irrPct >= 0 && irrPct <= 25 && (
                <g>
                  <circle cx={x(irrPct)} cy={y(0)} r={5.5} fill={C.sun} stroke={C.surface} strokeWidth={2} />
                  <text x={x(irrPct)} y={y(0) + 18} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.ink}>
                    IRR {fmt(irrPct, 1)}%
                  </text>
                </g>
              )}
            </>
          );
        }}
      </Plot>
    </Figure>
  );
}

/* ============================================================= payback */

function crossing(series: number[]): number | null {
  for (let i = 1; i < series.length; i++) {
    if (series[i - 1] < 0 && series[i] >= 0) return i - 1 + -series[i - 1] / (series[i] - series[i - 1]);
  }
  return null;
}

export function PaybackFigure() {
  const [disc, setDisc] = useState(6);
  const [costW, setCostW] = useState(1.1);
  const r = calculateFinancial(demoInputs(costW, 0.15, disc));
  const simple: number[] = [];
  const discounted: number[] = [];
  let a = 0;
  let b = 0;
  r.cashflows.forEach((cf, t) => {
    a += cf;
    b += cf / Math.pow(1 + disc / 100, t);
    simple.push(a);
    discounted.push(b);
  });
  const sp = crossing(simple);
  const dp = crossing(discounted);
  const lo = Math.min(...simple, ...discounted);
  const hi = Math.max(...simple, ...discounted, 0);
  const pad = (hi - lo) * 0.08;

  return (
    <Figure
      title="Fig. — Cumulative cash flow: simple vs discounted payback"
      controls={
        <>
          <Range label="Discount rate" value={disc} min={0} max={12} step={0.5} digits={1} unit="%" onChange={setDisc} />
          <Range label="System cost" value={costW} min={0.5} max={2.5} step={0.05} digits={2} unit=" $/W" onChange={setCostW} />
        </>
      }
      stats={
        <>
          <Stat label="Simple payback" value={sp != null ? fmt(sp, 1) : "never"} unit={sp != null ? " yr" : ""} />
          <Stat label="Discounted payback" value={dp != null ? fmt(dp, 1) : "never"} unit={dp != null ? " yr" : ""} />
          <Stat label="Cumulative @ yr 25" value={money(simple[simple.length - 1])} />
          <Stat label="= NPV" value={money(discounted[discounted.length - 1])} hint="discounted line's end point" />
        </>
      }
      caption="Both lines start at −C₀ and climb with each year's net cash flow (the same rows as the Financial tab's cash-flow table). The discounted line climbs more slowly, so it crosses zero later — and its end point is exactly the NPV. Everything right of the crossing is what payback ignores."
    >
      <Plot
        ariaLabel="Cumulative cash flow over project life, simple and discounted"
        height={240}
        margin={{ t: 12, r: 16, b: 34, l: 56 }}
        xDomain={[0, 25]}
        yDomain={[lo - pad, hi + pad]}
        yFmt={kMoney}
        xLabel="project year"
        yLabel="cumulative cash"
        hover={(t) => {
          const i = Math.min(25, Math.max(0, Math.round(t)));
          return {
            x: i,
            title: `End of year ${i}`,
            rows: [
              { label: "Simple", value: money(simple[i]), color: C.sun, y: simple[i] },
              { label: "Discounted", value: money(discounted[i]), color: C.blue, y: discounted[i] },
            ],
          };
        }}
      >
        {({ x, y, iw }) => (
          <>
            <line x1={0} x2={iw} y1={y(0)} y2={y(0)} stroke={C.ink} opacity={0.6} />
            <path d={path(simple.map((v, i) => [x(i), y(v)]))} stroke={C.sun} strokeWidth={2} fill="none" />
            <path d={path(discounted.map((v, i) => [x(i), y(v)]))} stroke={C.blue} strokeWidth={2} fill="none" />
            {[
              { v: sp, label: "simple", color: C.sun, dy: -10 },
              { v: dp, label: "discounted", color: C.blue, dy: 18 },
            ].map((m) =>
              m.v != null ? (
                <g key={m.label}>
                  <circle cx={x(m.v)} cy={y(0)} r={5} fill={m.color} stroke={C.surface} strokeWidth={2} />
                  <text x={x(m.v)} y={y(0) + m.dy} textAnchor="middle" fontSize={10.5} fill={C.ink}>
                    {fmt(m.v, 1)} yr
                  </text>
                </g>
              ) : null
            )}
          </>
        )}
      </Plot>
      <Legend
        items={[
          { label: "Simple (undiscounted) cumulative", color: C.sun },
          { label: `Discounted at ${fmt(disc, 1)}%`, color: C.blue },
        ]}
      />
    </Figure>
  );
}

/* ============================================================== CAPEX */

const CAT = [
  { key: "modules", label: "Modules", color: "#2f73b8" },
  { key: "inverter", label: "Inverters", color: "#e28a1e" },
  { key: "structure", label: "Structure / floats", color: "#1f9d6b" },
  { key: "electrical", label: "Electrical & grid", color: "#8a63c7" },
  { key: "labour", label: "Installation", color: "#b3462f" },
  { key: "fees", label: "EPC + contingency", color: "#d4a72c" },
] as const;
type CatKey = (typeof CAT)[number]["key"];

const LINE_CAT: Record<string, CatKey> = {
  modules: "modules",
  inverter: "inverter",
  racking: "structure",
  civil: "structure",
  pontoon: "structure",
  anchor: "structure",
  bos: "electrical",
  mv: "electrical",
  grid: "electrical",
  cable: "electrical",
  shore: "electrical",
  labour: "labour",
};

const TYPES: { key: SystemType; label: string }[] = [
  { key: "rooftop", label: "Rooftop" },
  { key: "ground", label: "Ground-mount" },
  { key: "fpv", label: "Floating" },
];

export function CapexFigure() {
  const [scale, setScale] = useState<ScaleTier>("medium");
  const [hover, setHover] = useState<{ t: SystemType; c: CatKey } | null>(null);

  const bars = TYPES.map((t) => {
    const res = capexCalc(t.key, 1, capexPresetRates(t.key, scale)); // 1 kWp → cost in $ = $/kWp; ÷1000 → $/Wp
    const cats: Record<CatKey, { v: number; items: string[] }> = {
      modules: { v: 0, items: [] },
      inverter: { v: 0, items: [] },
      structure: { v: 0, items: [] },
      electrical: { v: 0, items: [] },
      labour: { v: 0, items: [] },
      fees: { v: (res.epcCost + res.contCost) / 1000, items: ["EPC fee", "Contingency"] },
    };
    for (const l of res.lines) {
      const k = LINE_CAT[l.id] ?? "electrical";
      cats[k].v += l.cost / 1000;
      cats[k].items.push(l.label);
    }
    return { ...t, total: res.total / 1000, cats };
  });

  const W = 640;
  const L = 104;
  const maxT = Math.max(...bars.map((b) => b.total));
  const x = linear(0, Math.ceil(maxT * 10 + 1) / 10, L, W - 64);
  const rowH = 44;
  const H = bars.length * rowH + 34;
  const ticks = Array.from({ length: Math.floor(x.domain[1] / 0.2) + 1 }, (_, i) => i * 0.2);
  const hv = hover ? bars.find((b) => b.key === hover.t)! : null;

  return (
    <Figure
      title="Fig. — CAPEX build-up by system type ($/Wp)"
      controls={
        <Segmented
          label="Project scale"
          value={scale}
          onChange={setScale}
          options={[
            { value: "small", label: "Small" },
            { value: "medium", label: "Medium" },
            { value: "large", label: "Large" },
          ]}
        />
      }
      stats={bars.map((b) => (
        <Stat key={b.key} label={b.label} value={`$${fmt(b.total, 2)}`} unit="/Wp" hint={`±30% → $${fmt(b.total * 0.7, 2)}–${fmt(b.total * 1.3, 2)}`} />
      ))}
      caption={`Scale tiers: rooftop ${CAPEX_DEFS.rooftop.scaleLabels.join(" / ")}; ground ${CAPEX_DEFS.ground.scaleLabels.join(" / ")}; floating ${CAPEX_DEFS.fpv.scaleLabels.join(" / ")}. Computed with the app's capexPresetRates() + capexCalc() presets, grouped into six buckets (hover a segment for its line items). Floating swaps racking for pontoons and mooring and adds marine cabling, which is why its structure and electrical segments are the largest. EPC and contingency are percentages, so they scale with everything to their left.`}
    >
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} style={figureMin(W)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Stacked CAPEX per watt by system type" {...hoverEnd(() => setHover(null))}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={4} y2={H - 26} stroke={C.grid} />
              <text x={x(v)} y={H - 10} textAnchor="middle" fontSize={10.5} fill={C.muted} className="font-mono">
                ${v.toFixed(1)}
              </text>
            </g>
          ))}
          {bars.map((b, i) => {
            const yy = 8 + i * rowH;
            let acc = 0;
            return (
              <g key={b.key}>
                <text x={L - 10} y={yy + 17} textAnchor="end" fontSize={11.5} fontWeight={600} fill={C.ink}>
                  {b.label}
                </text>
                {CAT.map((c) => {
                  const v = b.cats[c.key].v;
                  const x0 = x(acc);
                  acc += v;
                  const w = Math.max(0, x(acc) - x0 - 2);
                  const dim = hover && !(hover.t === b.key && hover.c === c.key);
                  return (
                    <g key={c.key} onPointerEnter={() => setHover({ t: b.key, c: c.key })}>
                      <rect x={x0} y={yy} width={w} height={24} rx={2} fill={c.color} opacity={dim ? 0.45 : 1} />
                      {w > 34 && (
                        <text x={x0 + w / 2} y={yy + 16} textAnchor="middle" fontSize={10} fill={c.color === "#e28a1e" || c.color === "#d4a72c" ? C.ink : "#fff"} className="font-mono" pointerEvents="none">
                          {v.toFixed(2)}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text x={x(b.total) + 6} y={yy + 16} fontSize={11} fontWeight={600} fill={C.ink} className="font-mono">
                  ${fmt(b.total, 2)}
                </text>
              </g>
            );
          })}
        </svg>
        {hover && hv && (
          <div className="pointer-events-none absolute top-0 right-2 z-10 min-w-[180px] border border-paper-200 bg-paper-0/95 px-2.5 py-1.5 text-[11px] shadow-sm">
            <div className="font-medium text-ink-900">
              {hv.label} · {CAT.find((c) => c.key === hover.c)!.label}
            </div>
            <div className="font-mono text-ink-900">
              ${hv.cats[hover.c].v.toFixed(3)}/Wp · {fmt((hv.cats[hover.c].v / hv.total) * 100, 0)}% of total
            </div>
            {hv.cats[hover.c].items.map((it) => (
              <div key={it} className="text-muted-foreground">
                {it}
              </div>
            ))}
          </div>
        )}
      </div>
      <Legend items={CAT.map((c) => ({ label: c.label, color: c.color, kind: "bar" as const }))} />
    </Figure>
  );
}
