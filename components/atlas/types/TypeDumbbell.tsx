"use client";

import { hoverEnd } from "@/lib/pointer";
import { INK, TYPE_COLOR } from "@/lib/atlas/color";
import { TYPES } from "@/lib/atlas/compare";
import type { SolarType } from "@/lib/atlas/engine";
import { useAtlasStore } from "@/lib/atlas/store";
import { linear, niceTicks } from "@/components/wiki/figures/kit";
import { Choice, Legend, Panel, useWidth } from "../ui";

export const TYPE_NAMES: Record<SolarType, string> = { farm: "Solar farm", floating: "Floating", rooftop: "Rooftop" };
const ROW = 27;
export type TypeRow = { id: string; name: string } & Record<SolarType, number>;

/** LCOE of the three types in every place, joined by a line. */
export function TypeDumbbell({ rows, insight }: { rows: TypeRow[]; insight: string }) {
  const [ref, width] = useWidth();
  const { place, hoverPlace, financed, setPlace, setHoverPlace, setFinanced } = useAtlasStore();
  const left = width < 480 ? 116 : 136;
  const top = Math.max(...rows.flatMap((r) => TYPES.map((t) => r[t]))) * 1.04;
  const x = linear(0, top, left, width - 14);
  const H = 24 + rows.length * ROW;
  const order = [...rows].sort((a, b) => a.farm - b.farm);

  return (
    <Panel
      title="The same sun, three prices"
      hint="LCOE for each type of large plant, cheapest farm first. Click a place to open it everywhere."
      insight={insight}
      actions={
        <Choice
          label="Financing in this chart"
          value={financed ? "country" : "same"}
          onChange={(v) => setFinanced(v === "country")}
          options={[
            { value: "same", label: "Same cost" },
            { value: "country", label: "Country financing" },
          ]}
        />
      }
    >
      <div ref={ref}>
        <svg width={width} height={H} className="block" {...hoverEnd(() => setHoverPlace(null))}>
          {niceTicks(0, top, 5).map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={20} y2={H} stroke={INK.grid} />
              <text x={x(v)} y={12} textAnchor="middle" fontSize={11} fill={INK.muted} className="font-mono">
                {v}¢
              </text>
            </g>
          ))}
          {order.map((r, i) => {
            const on = r.id === place;
            const v = TYPES.map((t) => r[t]);
            return (
              <g
                key={r.id}
                role="button"
                tabIndex={0}
                aria-label={`${r.name}: ${TYPES.map((t) => `${TYPE_NAMES[t]} ${r[t].toFixed(2)} cents`).join(", ")}`}
                style={{ transform: `translateY(${24 + i * ROW}px)`, transition: "transform 400ms ease-out" }}
                className="cursor-pointer focus-visible:outline-2 focus-visible:outline-solar-300"
                onPointerEnter={() => setHoverPlace(r.id)}
                onClick={() => setPlace(r.id)}
                onKeyDown={(e) => e.key === "Enter" && setPlace(r.id)}
              >
                <rect width={width} height={ROW} fill={r.id === hoverPlace ? "#12213a" : "transparent"} />
                <text x={left - 12} y={ROW / 2} dy="0.34em" textAnchor="end" fontSize={12} fontWeight={on ? 600 : 400} fill={on ? "#fff" : INK.text}>
                  {on ? "▸ " : ""}
                  {r.name.split(",")[0]}
                </text>
                <line x1={x(Math.min(...v))} x2={x(Math.max(...v))} y1={ROW / 2} y2={ROW / 2} stroke={INK.axis} strokeWidth={3} />
                {TYPES.map((t) => (
                  <circle key={t} cx={x(r[t])} cy={ROW / 2} r={6} fill={TYPE_COLOR[t]} stroke={INK.surface} strokeWidth={2}>
                    <title>{`${TYPE_NAMES[t]}: ${r[t].toFixed(2)}¢/kWh`}</title>
                  </circle>
                ))}
                {r.id === hoverPlace && x(Math.min(...v)) - left > 150 && (
                  <text x={x(Math.min(...v)) - 12} y={ROW / 2} dy="0.34em" textAnchor="end" fontSize={11} fill="#fff" className="font-mono">
                    {v.map((c) => c.toFixed(2)).join(" / ")}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-3">
        <Legend items={TYPES.map((t) => ({ id: t, name: TYPE_NAMES[t], color: TYPE_COLOR[t] }))} />
      </div>
    </Panel>
  );
}
