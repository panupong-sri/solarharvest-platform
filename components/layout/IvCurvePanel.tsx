"use client";

import "@/lib/chartSetup";
import { useMemo } from "react";
import { Line } from "react-chartjs-2";
import type { ChartDataset, ChartOptions } from "chart.js";
import { AIR_TEMP_C, type IvCurve, type OperatingPoint, type OperatingStatus } from "@/lib/ivCurve";
import type { InverterSpecs } from "@/lib/types";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

const CURVE = "#2f73b8";
const POINT = "#e28a1e";
const REFERENCE = "#b9c6d6";
const WINDOW_FILL = "rgba(31,157,107,0.09)";

const STATUS: Record<OperatingStatus, { label: string; detail: string; className: string }> = {
  mppt: { label: "✓ MPPT", detail: "Holding the maximum power point.", className: "text-positive" },
  window: {
    label: "⚠ Edge of MPPT window",
    detail: "The maximum power point is outside the inverter's voltage window.",
    className: "text-solar-700",
  },
  clipping: {
    label: "⚠ Clipping",
    detail: "The array can give more than the inverter is rated for, so it moves to a higher voltage.",
    className: "text-solar-700",
  },
  off: { label: "○ Off", detail: "Too little light to start the inverter.", className: "text-ink-500" },
};

const num = (n: number, digits: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Round axis limit and tick step that cover a value with 4 to 8 ticks. */
function niceAxis(value: number): { max: number; step: number } {
  const decade = Math.pow(10, Math.floor(Math.log10(value / 4)));
  const step = [1, 2, 5, 10].map((m) => m * decade).find((s) => value / s <= 8) ?? 10 * decade;
  return { step, max: Math.ceil(value / step) * step };
}

type XY = { x: number; y: number };

type Axis = ReturnType<typeof niceAxis>;

function chartOptions(x: Axis, y: Axis, yTitle: string, unit: string): ChartOptions<"line"> {
  const tick = { color: "#3C4859", font: { size: 10 } };
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: "nearest", axis: "x", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#ffffff",
        titleColor: "#17202B",
        bodyColor: "#3C4859",
        borderColor: "#D8E1EC",
        borderWidth: 1,
        padding: 8,
        displayColors: false,
        // Only the live curve and the operating point have values to read.
        filter: (item) => item.dataset.label === "Now" || item.dataset.label === "Operating point",
        callbacks: {
          title: (items) => (items[0] ? `${num(items[0].parsed.x ?? 0, 0)} V` : ""),
          label: (c) => `${c.dataset.label}: ${num(c.parsed.y ?? 0, 1)} ${unit}`,
        },
      },
    },
    // Fixed for the whole day, so the curve visibly grows and shrinks.
    scales: {
      x: {
        type: "linear",
        min: 0,
        max: x.max,
        grid: { color: "#E9EEF5" },
        ticks: { ...tick, stepSize: x.step },
        title: { display: true, text: "Voltage (V)", ...tick },
      },
      y: {
        min: 0,
        max: y.max,
        grid: { color: "#E9EEF5" },
        ticks: { ...tick, stepSize: y.step },
        title: { display: true, text: yTitle, ...tick },
      },
    },
  };
}

const line = (label: string, data: XY[], color: string, extra: Partial<ChartDataset<"line", XY[]>> = {}) =>
  ({ label, data, borderColor: color, borderWidth: 2, pointRadius: 0, pointHitRadius: 0, fill: false, ...extra }) as ChartDataset<
    "line",
    XY[]
  >;

const marker = (at: XY) =>
  line("Operating point", [at], POINT, {
    pointRadius: 6,
    pointHoverRadius: 7,
    pointBackgroundColor: POINT,
    pointBorderColor: "#ffffff",
    pointBorderWidth: 2,
    order: -1,
  });

/** Live I-V and P-V curves at one inverter's DC input. */
export function IvCurvePanel({
  curve,
  reference,
  op,
  inverter,
  vMax: vLimit,
  iMax: iLimit,
  poaWm2,
  cellC,
}: {
  curve: IvCurve | null;
  /** The same array at 1000 W/m² and 25 °C. */
  reference: IvCurve | null;
  op: OperatingPoint;
  inverter: InverterSpecs;
  vMax: number;
  iMax: number;
  poaWm2: number;
  cellC: number;
}) {
  const refKw = reference ? (reference.mpp.v * reference.mpp.i) / 1000 : 1;
  const pLimit = Math.max(refKw, inverter.Pdco_W / 1000) * 1.08;
  const axes = useMemo(
    () => ({ v: niceAxis(vLimit), i: niceAxis(iLimit), p: niceAxis(pLimit) }),
    [vLimit, iLimit, pLimit],
  );
  const ivOptions = useMemo(() => chartOptions(axes.v, axes.i, "Current (A)", "A"), [axes]);
  const pvOptions = useMemo(() => chartOptions(axes.v, axes.p, "DC power (kW)", "kW"), [axes]);
  const vMax = axes.v.max;
  const iMax = axes.i.max;
  const pMax = axes.p.max;

  const { Mppt_low_V: low, Mppt_high_V: high } = inverter;
  const hasWindow = !!(low && high);
  const windowBand = (yMax: number) =>
    hasWindow
      ? [
          line(
            "MPPT window",
            [
              { x: low, y: yMax },
              { x: Math.min(high, vMax), y: yMax },
            ],
            "transparent",
            { borderWidth: 0, backgroundColor: WINDOW_FILL, fill: "origin", order: 10 },
          ),
        ]
      : [];

  const running = op.rOhm !== null;
  const loadEnd = op.rOhm ? Math.min(vMax, iMax * op.rOhm) : 0;
  const iv = [
    ...(running ? [marker({ x: op.v, y: op.i })] : []),
    line("Now", curve?.points.map((p) => ({ x: p.v, y: p.i })) ?? [], CURVE),
    ...(op.rOhm
      ? [line("Load line", [{ x: 0, y: 0 }, { x: loadEnd, y: loadEnd / op.rOhm }], POINT, { borderDash: [6, 4] })]
      : []),
    line("Reference", reference?.points.map((p) => ({ x: p.v, y: p.i })) ?? [], REFERENCE, { order: 5 }),
    ...windowBand(iMax),
  ];
  const kw = (p: { v: number; i: number }) => ({ x: p.v, y: (p.v * p.i) / 1000 });
  const pv = [
    ...(running ? [marker(kw(op))] : []),
    line("Now", curve?.points.map(kw) ?? [], CURVE),
    line("Rated input", [{ x: 0, y: inverter.Pdco_W / 1000 }, { x: vMax, y: inverter.Pdco_W / 1000 }], "#667285", {
      borderWidth: 1,
      borderDash: [3, 3],
    }),
    line("Reference", reference?.points.map(kw) ?? [], REFERENCE, { order: 5 }),
    ...windowBand(pMax),
  ];

  const status = STATUS[op.status];
  const readouts: [string, string, DefinitionId][] = [
    ["Voltage", running ? `${num(op.v, 0)} V` : "—", "operatingVoltage"],
    ["Current", running ? `${num(op.i, 1)} A` : "—", "operatingCurrent"],
    ["DC power", `${num(op.dcW / 1000, 1)} kW`, "operatingDc"],
    ["AC power", `${num(op.acW / 1000, 1)} kW`, "operatingAc"],
    ["Load R = V / I", op.rOhm ? `${num(op.rOhm, op.rOhm < 10 ? 2 : 1)} Ω` : "—", "loadResistance"],
    ["Slope 1 / R", op.rOhm ? `${num(1 / op.rOhm, 3)} A/V` : "—", "loadSlope"],
    ["Light on modules", `${num(poaWm2, 0)} W/m²`, "lightOnModules"],
    ["Cell temperature", `${num(cellC, 0)} °C`, "cellTemperature"],
  ];

  return (
    <section aria-label="Inverter I-V curve" className="space-y-3 border border-paper-200 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="font-mono text-[11px] tracking-wide text-ink-600 uppercase">
          I-V curve · one inverter&apos;s DC input <InfoTip id="ivCurve" />
        </div>
        <div className="text-xs text-ink-600">
          <span className={`font-semibold ${status.className}`}>{status.label}</span> · {status.detail}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="h-56 min-w-0">
          <Line
            data={{ datasets: iv }}
            options={ivOptions}
            aria-label="Current against voltage, with the operating point and load line"
          />
        </div>
        <div className="h-56 min-w-0">
          <Line
            data={{ datasets: pv }}
            options={pvOptions}
            aria-label="DC power against voltage, with the operating point"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-600">
        <Key swatch={<span className="h-0.5 w-5" style={{ background: CURVE }} />}>Now</Key>
        <Key swatch={<span className="size-2.5 rounded-full" style={{ background: POINT }} />}>Operating point</Key>
        <Key swatch={<span className="w-5 border-t-2 border-dashed" style={{ borderColor: POINT }} />}>
          Load line, slope 1/R
        </Key>
        <Key swatch={<span className="h-0.5 w-5" style={{ background: REFERENCE }} />}>1000 W/m², 25 °C</Key>
        <Key swatch={<span className="w-5 border-t border-dashed border-ink-400" />}>Inverter rated DC input</Key>
        {hasWindow && (
          <Key swatch={<span className="h-2.5 w-5" style={{ background: "rgba(31,157,107,0.2)" }} />}>
            MPPT window {num(low, 0)}–{num(high, 0)} V
          </Key>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-[11px] text-ink-600 sm:grid-cols-4">
        {readouts.map(([label, value, info]) => (
          <div key={label}>
            <dt>
              {label} <InfoTip id={info} />
            </dt>
            <dd className="font-sans text-sm font-semibold text-ink-900 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <p className="text-xs text-ink-600">
        Assumes a clear sky, {AIR_TEMP_C} °C air and no row shading or cable losses, so it will not match the
        weather-based yield.
      </p>
    </section>
  );
}

function Key({ swatch, children }: { swatch: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {swatch}
      <span>{children}</span>
    </span>
  );
}
