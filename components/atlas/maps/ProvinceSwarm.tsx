"use client";

import { hoverEnd } from "@/lib/pointer";
import { useMemo } from "react";
import { forceCollide, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import { css, glow, INK } from "@/lib/atlas/color";
import { regionInsight } from "@/lib/atlas/insights";
import { brightness, LAYERS, position, type Layer, type Province } from "@/lib/atlas/maps";
import { linear } from "@/components/wiki/figures/kit";
import { Panel, useWidth } from "../ui";

const R = 5.5;
const ROW = 62;
const REGIONS = ["Northern", "Northeastern", "Western", "Central", "Eastern", "Southern"];
type Dot = SimulationNodeDatum & { i: number; x: number; y: number };

/** One dot per province, grouped by region, pushed apart so none overlap. */
export function ProvinceSwarm({
  provinces,
  values,
  layer,
  range,
  hovered,
  onHover,
}: {
  provinces: Province[];
  values: number[];
  layer: Layer;
  range: [number, number];
  hovered: number | null;
  onHover: (province: number | null) => void;
}) {
  const [ref, width] = useWidth();
  const left = width > 480 ? 96 : 14;
  // Wider than the colours where a province lies outside them.
  const [low, high] = [Math.min(range[0], ...values), Math.max(range[1], ...values)];
  const x = useMemo(() => linear(low, high, left + 10, width - 14), [low, high, left, width]);
  const top = left > 20 ? 4 : 16;

  const dots = useMemo(() => {
    const nodes = provinces.map((p, i): Dot => ({ i, x: x(values[i]), y: top + (REGIONS.indexOf(p.region) + 0.5) * ROW }));
    const homes = nodes.map((n) => [n.x, n.y]);
    forceSimulation(nodes)
      .force("x", forceX<Dot>((_, i) => homes[i][0]).strength(0.9))
      .force("y", forceY<Dot>((_, i) => homes[i][1]).strength(0.12))
      .force("apart", forceCollide(R + 0.8))
      .stop()
      .tick(140);
    return nodes;
  }, [provinces, values, x, top]);

  const { format } = LAYERS[layer];
  const height = top + REGIONS.length * ROW;
  const value = useMemo(() => {
    const of = new Map(provinces.map((p, i) => [p, values[i]]));
    return (p: Province) => of.get(p)!;
  }, [provinces, values]);
  const active = hovered === null ? null : dots[hovered];
  const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const named = active ? [] : [order[0][1], order[order.length - 1][1]];

  return (
    <Panel
      title="77 provinces side by side"
      hint="Each dot is a province, placed by its average and grouped by region. Hover or tap a dot to find it on the map, or the map to find its dot."
      insight={regionInsight(provinces, layer, value)}
    >
      <div ref={ref}>
        <svg width={width} height={height + 24} role="img" aria-label={`${LAYERS[layer].name} by province and region. The table below has every value.`} className="block" {...hoverEnd(() => onHover(null))}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const v = low + (high - low) * t;
            return (
              <g key={t}>
                <line x1={x(v)} x2={x(v)} y1={0} y2={height} stroke={INK.grid} />
                <text x={x(v)} y={height + 16} textAnchor={t === 1 ? "end" : t === 0 ? "start" : "middle"} fontSize={11} fill={INK.muted} className="font-mono">
                  {format(v).replace("/kWh", "")}
                </text>
              </g>
            );
          })}
          {REGIONS.map((name, i) => (
            <text key={name} x={left > 20 ? left - 4 : 0} y={top + (i + 0.5) * ROW - (left > 20 ? 0 : 24)} dy="0.32em" textAnchor={left > 20 ? "end" : "start"} fontSize={12} fill={INK.text}>
              {name}
            </text>
          ))}
          {dots.map((d) => (
            <circle
              key={d.i}
              r={hovered === d.i ? R + 2 : R}
              fill={css(glow(brightness(layer, position(layer, values[d.i], range))))}
              fillOpacity={hovered === null || hovered === d.i ? 1 : 0.35}
              stroke={hovered === d.i ? "#fff" : INK.axis}
              strokeWidth={hovered === d.i ? 2 : 1}
              style={{ transform: `translate(${d.x}px, ${d.y}px)`, transition: "transform 400ms ease-out" }}
              onPointerEnter={() => onHover(d.i)}
            />
          ))}
          {[...named, ...(active ? [active.i] : [])].map((i) => {
            const end = dots[i].x > width - 170;
            return (
              <text key={i} x={dots[i].x + (end ? -11 : 11)} y={dots[i].y} dy="0.32em" textAnchor={end ? "end" : "start"} fontSize={12} fontWeight={600} fill="#fff" stroke={INK.surface} strokeWidth={4} paintOrder="stroke" className="pointer-events-none">
                {provinces[i].name} {format(values[i])}
              </text>
            );
          })}
        </svg>
      </div>
    </Panel>
  );
}
