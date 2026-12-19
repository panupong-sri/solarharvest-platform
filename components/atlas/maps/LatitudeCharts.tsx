"use client";

import { hoverEnd } from "@/lib/pointer";
import { useEffect, useMemo, useRef, useState } from "react";
import { css, glow, GLOW_GRADIENT, INK } from "@/lib/atlas/color";
import { latitudeInsight } from "@/lib/atlas/insights";
import { LAYERS, position, rowMeans, rowMonths, type Grid, type Layer } from "@/lib/atlas/maps";
import { MONTHS } from "@/lib/hourlyYear";
import { path } from "@/components/wiki/figures/kit";
import { Panel, ScaleKey } from "../ui";

export const latName = (lat: number) => (lat === 0 ? "Equator" : `${Math.abs(lat)}°${lat < 0 ? "S" : "N"}`);

/** Average of the map's layer by latitude, lined up with the map beside it. */
export function LatitudeProfile({
  grid,
  values,
  layer,
  range,
  yOf,
  height,
}: {
  grid: Grid;
  values: Float32Array;
  layer: Layer;
  range: [number, number];
  yOf: (lat: number) => number;
  height: number;
}) {
  const W = 168;
  const left = 46;
  const means = useMemo(() => rowMeans(grid, values), [grid, values]);
  const at = (v: number) => left + position(layer, v, range) * (W - left - 4);
  const runs: [number, number][][] = [[]];
  means.forEach((v, r) => {
    if (Number.isFinite(v)) runs[runs.length - 1].push([at(v), yOf(grid.south + (r + 0.5) * grid.step)]);
    else if (runs[runs.length - 1].length) runs.push([]);
  });
  const { format } = LAYERS[layer];
  return (
    <svg width={W} height={height + 18} role="img" aria-label={`${LAYERS[layer].name} by latitude`} className="block shrink-0">
      {[60, 40, 20, 0, -20, -40].map((lat) => (
        <g key={lat}>
          <line x1={left} x2={W} y1={yOf(lat)} y2={yOf(lat)} stroke={INK.grid} />
          <text x={left - 6} y={yOf(lat)} dy="0.32em" textAnchor="end" fontSize={10} fill={INK.muted} className="font-mono">
            {lat === 0 ? "0°" : latName(lat)}
          </text>
        </g>
      ))}
      {runs.map((run, i) => run.length > 1 && <path key={i} d={`${path(run)}L${left},${run[run.length - 1][1]}L${left},${run[0][1]}Z`} fill="#d98a1f" opacity={0.2} />)}
      {runs.map((run, i) => run.length > 1 && <path key={i} d={path(run)} fill="none" stroke="#d98a1f" strokeWidth={2} />)}
      <text x={left} y={height + 13} fontSize={10} fill={INK.muted} className="font-mono">
        {format(range[0]).replace("/kWh", "")}
      </text>
      <text x={W} y={height + 13} textAnchor="end" fontSize={10} fill={INK.muted} className="font-mono">
        {format(range[1]).replace("/kWh", "")}
      </text>
    </svg>
  );
}

const TOP = 6.5;

/** Seasons by latitude: the same data turned into a calendar. */
export function LatitudeMonths({ grid }: { grid: Grid }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState<{ month: number; row: number } | null>(null);
  const months = useMemo(() => rowMonths(grid), [grid]);
  const rows = months[0].length;
  const north = grid.south + rows * grid.step;
  const insight = useMemo(() => latitudeInsight(Array.from({ length: rows }, (_, r) => grid.south + (r + 0.5) * grid.step), months), [grid, months, rows]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 12, rows);
    months.forEach((month, m) =>
      month.forEach((v, r) => {
        if (!Number.isFinite(v)) return;
        ctx.fillStyle = css(glow(v / TOP));
        ctx.fillRect(m, rows - 1 - r, 1, 1);
      }),
    );
  }, [months, rows]);

  function point(e: React.PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect();
    const month = Math.min(11, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * 12)));
    const row = Math.min(rows - 1, Math.max(0, rows - 1 - Math.floor(((e.clientY - r.top) / r.height) * rows)));
    setAt({ month, row });
  }

  const value = at ? months[at.month][at.row] : NaN;
  const lat = at ? grid.south + (at.row + 0.5) * grid.step : 0;
  return (
    <Panel title="Where the seasons bite" hint="Average output on land at each latitude, month by month. A bright band all year means steady solar power." insight={insight}>
      <div className="pl-14">
        <div
          className="relative h-72 cursor-crosshair"
          onPointerMove={point}
          {...hoverEnd(() => setAt(null))}
          onPointerDown={point}
        >
          <canvas ref={canvas} width={12} height={rows} className="block h-full w-full" style={{ imageRendering: "pixelated" }} role="img" aria-label="Output by latitude and month" />
          {[60, 40, 20, 0, -20, -40].map((l) => (
            <div key={l} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-haze-100/15" style={{ top: `${((north - l) / (rows * grid.step)) * 100}%` }}>
              <span className="absolute right-full mr-2 -translate-y-1/2 font-mono text-[11px] text-haze-400">{latName(l)}</span>
            </div>
          ))}
        </div>
        <div aria-hidden className="mt-1.5 grid grid-cols-12 text-center font-mono text-[11px] text-haze-400">
          {MONTHS.map((m) => (
            <span key={m}>
              {m[0]}
              <span className="hidden sm:inline">{m.slice(1)}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <ScaleKey gradient={GLOW_GRADIENT} from="0" to={`${TOP} kWh/kWp a day`} />
        <span className="font-mono text-xs text-haze-300">
          {at && (Number.isFinite(value) ? `${MONTHS[at.month]}, ${latName(Math.round(lat))}: ${value.toFixed(1)} kWh` : "No land here")}
        </span>
      </div>
    </Panel>
  );
}
