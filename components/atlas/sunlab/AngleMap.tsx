"use client";

import { useMemo } from "react";
import { contours } from "d3-contour";
import { css, glow, GLOW_GRADIENT, INK } from "@/lib/atlas/color";
import { MAP_AZIMUTHS, MAP_TILTS, type AngleMap as AngleMapData } from "@/lib/atlas/engine";
import { angleInsight } from "@/lib/atlas/insights";
import { linear } from "@/components/wiki/figures/kit";
import { bearing, Panel, ScaleKey, TextButton, useWidth } from "../ui";

const H = 250;
const M = { t: 8, r: 10, b: 30, l: 34 };
const BANDS = 12;

export function AngleMap({
  map,
  tilt,
  azimuth,
  total,
  tracking,
  pair,
  onAngle,
}: {
  map: AngleMapData;
  tilt: number;
  azimuth: number;
  total: number;
  tracking: boolean;
  /** East-West pairs: the map is for two panels back to back. */
  pair: boolean;
  onAngle: (angle: { tilt: number; azimuth: number } | null) => void;
}) {
  const [ref, width] = useWidth(420);
  const iw = width - M.l - M.r;
  const ih = H - M.t - M.b;
  const x = linear(0, 360, 0, iw);
  const y = linear(0, 90, ih, 0);

  const { bands, low, high } = useMemo(() => {
    const flat = map.values.flat();
    const low = Math.min(...flat);
    const high = Math.max(...flat);
    const cols = MAP_AZIMUTHS.length;
    const rows = MAP_TILTS.length;
    const levels = Array.from({ length: BANDS }, (_, i) => low + ((high - low) * i) / BANDS);
    // d3 puts grid values at cell centres, so shift by half a cell and stretch.
    const bands = contours()
      .size([cols, rows])
      .thresholds(levels)(flat)
      .map((c, i) => ({
        fill: css(glow(0.12 + (0.83 * i) / (BANDS - 1))),
        rings: c.coordinates.flat().map((ring) =>
          ring.map(([cx, cy]) => [((cx - 0.5) / (cols - 1)) * 360, ((cy - 0.5) / (rows - 1)) * 90] as const),
        ),
      }));
    return { bands, low, high };
  }, [map]);

  function drag(e: React.PointerEvent<SVGSVGElement>) {
    if (tracking || (e.type === "pointermove" && e.buttons === 0)) return;
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number, hi: number) => Math.min(hi, Math.max(0, Math.round(v)));
    onAngle({
      azimuth: clamp(x.invert(e.clientX - r.left - M.l), 360) % 360,
      tilt: clamp(y.invert(e.clientY - r.top - M.t), 90),
    });
  }

  const insight = useMemo(() => angleInsight(map, pair), [map, pair]);
  const gap = (1 - total / map.best.total) * 100;
  return (
    <Panel
      title="Best angle finder"
      insight={insight}
      hint={
        tracking
          ? "Trackers aim themselves. This map is for fixed panels."
          : "Yearly output for every tilt and direction. Drag the dot to move the panel."
      }
      actions={
        <TextButton disabled={tracking} onClick={() => onAngle({ tilt: map.best.tilt, azimuth: map.best.azimuth })}>
          ★ Go to best
        </TextButton>
      }
    >
      <div ref={ref}>
        <svg
          width={width}
          height={H}
          className={`block touch-pan-y select-none ${tracking ? "opacity-60" : "cursor-move"}`}
          role="img"
          aria-label={`Best at ${map.best.tilt}° tilt facing ${bearing(map.best.azimuth)}, ${Math.round(map.best.total)} kWh per kWp. Use the tilt and azimuth sliders to move the panel.`}
          onPointerDown={drag}
          onPointerMove={drag}
        >
          <defs>
            <clipPath id="angle-map-clip">
              <rect width={iw} height={ih} />
            </clipPath>
          </defs>
          <g transform={`translate(${M.l},${M.t})`}>
            <g clipPath="url(#angle-map-clip)">
              <rect width={iw} height={ih} fill={bands[0].fill} />
              {bands.map((b, i) => (
                <path
                  key={i}
                  d={b.rings.map((ring) => `M${ring.map(([a, t]) => `${x(a)},${y(t)}`).join("L")}Z`).join("")}
                  fill={b.fill}
                  stroke={INK.surface}
                  strokeOpacity={0.35}
                />
              ))}
            </g>
            {[0, 30, 60, 90].map((t) => (
              <text key={t} x={-6} y={y(t)} dy={t === 90 ? "0.8em" : "0.32em"} textAnchor="end" fontSize={11} fill={INK.muted} className="font-mono">
                {t}°
              </text>
            ))}
            {["N", "E", "S", "W", "N"].map((l, i) => (
              <text key={i} x={x(i * 90)} y={ih + 18} textAnchor="middle" fontSize={11} fill={INK.muted} className="font-mono">
                {l}
              </text>
            ))}
            <text x={x(map.best.azimuth)} y={y(map.best.tilt)} dy="0.36em" textAnchor="middle" fontSize={18} fill="#0b1626" stroke="#fff" strokeWidth={0.8}>
              ★
            </text>
            {!tracking && <circle cx={x(azimuth)} cy={y(tilt)} r={8} fill="#3b87d0" stroke="#fff" strokeWidth={2.5} />}
          </g>
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <ScaleKey gradient={GLOW_GRADIENT} from={Math.round(low).toString()} to={`${Math.round(high)} kWh/kWp`} />
        <span className="text-xs text-haze-300">
          {tracking
            ? `Tracking adds ${(-gap).toFixed(0)}% over the best fixed angle`
            : gap < 0.1
              ? "This is the best angle"
              : `${gap.toFixed(1)}% below the best`}
        </span>
      </div>
    </Panel>
  );
}
