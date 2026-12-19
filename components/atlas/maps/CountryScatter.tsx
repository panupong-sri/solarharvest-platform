"use client";

import { hoverEnd } from "@/lib/pointer";
import { INK } from "@/lib/atlas/color";
import { countryInsight } from "@/lib/atlas/insights";
import { capacityFactor, LAYERS, TYPE_YIELD, type Country } from "@/lib/atlas/maps";
import { useAtlasStore } from "@/lib/atlas/store";
import { linear, niceTicks, path } from "@/components/wiki/figures/kit";
import { Choice, Panel, useWidth } from "../ui";

const M = { t: 26, r: 16, b: 40, l: 46 };
/** Always named, so the chart can be read without hovering. */
const NAMED = ["THA", "DEU", "SDN", "NAM", "SAU", "VEN", "EGY", "ARG", "IND", "USA", "GBR", "YEM", "CHL", "KEN", "NOR", "RUS"];

export function CountryScatter({
  countries,
  same,
  lcoe,
  hovered,
  onHover,
}: {
  countries: Country[];
  /** LCOE × yield with the same cost everywhere: draws the shared curve. */
  same: number;
  /** Cents per kWh by country index. */
  lcoe: number[];
  hovered: number | null;
  onHover: (country: number | null) => void;
}) {
  const [ref, width] = useWidth();
  const { financed, conditions, setFinanced } = useAtlasStore();
  const scale = TYPE_YIELD[conditions.type];
  // Fills the space beside the two panels on wide screens.
  const H = width > 560 ? 640 : 380;
  const iw = width - M.l - M.r;
  const ih = H - M.t - M.b;
  const list = countries.filter((c) => Number.isFinite(lcoe[c.index]));
  const x = linear(8, 25, 0, iw);
  // A few very risky countries would squash the rest, so they sit at the top edge.
  const limit = (same / (1000 * scale)) * 2;
  const y = linear(0, limit, ih, 0);
  const cf = (c: Country) => capacityFactor(c.yield * scale);
  const off = list.filter((c) => lcoe[c.index] > limit).length;
  const curve = Array.from({ length: 60 }, (_, i) => 8 + (17 * i) / 59).map((v): [number, number] => [x(v), y(Math.min(limit, same / ((v / 100) * 8760)))]);
  // Names are placed in order of NAMED. One that would cover another is left out.
  const placed: { c: Country; x: number; y: number; end: boolean }[] = [];
  for (const iso of NAMED) {
    const c = list.find((d) => d.iso === iso);
    if (!c) continue;
    const at = { c, x: x(cf(c)), y: y(Math.min(limit, lcoe[c.index])), end: x(cf(c)) > iw - 110 };
    if (placed.every((p) => Math.abs(p.y - at.y) > 15 || Math.abs(p.x - at.x) > 100)) placed.push(at);
  }
  const active = list.find((c) => c.index === hovered);

  return (
    <Panel
      title="Sunny but expensive?"
      hint="Each dot is a country, sized by land area. Further right is sunnier and lower is cheaper. Hover or tap to find it on the map."
      insight={countryInsight(countries, lcoe, financed)}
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
        <svg width={width} height={H} role="img" aria-label="Capacity factor and LCOE by country. The table below has every value." className="block" {...hoverEnd(() => onHover(null))}>
          <g transform={`translate(${M.l},${M.t})`}>
            {niceTicks(0, limit, 5).map((v) => (
              <g key={v}>
                <line x2={iw} y1={y(v)} y2={y(v)} stroke={INK.grid} />
                <text x={-8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.muted} className="font-mono">
                  {v}¢
                </text>
              </g>
            ))}
            {[10, 15, 20, 25].map((v) => (
              <text key={v} x={x(v)} y={ih + 17} textAnchor="middle" fontSize={11} fill={INK.muted} className="font-mono">
                {v}%
              </text>
            ))}
            <text x={iw} y={ih + 34} textAnchor="end" fontSize={11} fill={INK.text}>
              Capacity factor →
            </text>
            <text x={-M.l + 4} y={-12} fontSize={11} fill={INK.text}>
              ¢ per kWh
            </text>
            <path d={path(curve)} fill="none" stroke={INK.muted} strokeWidth={1.5} strokeDasharray="4 4" />
            {[...list]
              .sort((a, b) => Number(a.iso === "THA") - Number(b.iso === "THA") || b.area - a.area)
              .map((c) => {
                const on = hovered === null || hovered === c.index;
                return (
                  <circle
                    key={c.iso}
                    r={Math.min(22, 3 + Math.sqrt(c.area) * 0.5)}
                    fill={c.iso === "THA" ? "#3b87d0" : "#d98a1f"}
                    fillOpacity={on ? (c.iso === "THA" ? 1 : 0.62) : 0.14}
                    stroke={hovered === c.index ? "#fff" : INK.surface}
                    strokeWidth={1.5}
                    style={{ transform: `translate(${x(cf(c))}px, ${y(Math.min(limit, lcoe[c.index]))}px)`, transition: "transform 500ms ease-out" }}
                    onPointerEnter={() => onHover(c.index)}
                  />
                );
              })}
            {(active ? [active] : placed.map((p) => p.c)).map((c) => {
                const end = x(cf(c)) > iw - 110;
                return (
                  <text
                    key={c.iso}
                    textAnchor={end ? "end" : "start"}
                    dy="-0.7em"
                    fontSize={active ? 12 : 11}
                    fontWeight={active ? 600 : 400}
                    fill={active ? "#fff" : INK.text}
                    stroke={INK.surface}
                    strokeWidth={3}
                    paintOrder="stroke"
                    className="pointer-events-none"
                    style={{ transform: `translate(${x(cf(c)) + (end ? -4 : 4)}px, ${y(Math.min(limit, lcoe[c.index]))}px)`, transition: "transform 500ms ease-out" }}
                  >
                    {c.name}
                    {active && ` ${LAYERS.cf.format(cf(c))}, ${LAYERS.lcoe.format(lcoe[c.index])}`}
                  </text>
                );
            })}
          </g>
        </svg>
      </div>
      <p className="mt-1 text-xs text-haze-400">
        Dashed line: LCOE with the same cost everywhere. Thailand is blue.
        {off > 0 && ` ${off} ${off === 1 ? "country costs" : "countries cost"} more than the axis shows and ${off === 1 ? "sits" : "sit"} at the top edge.`}
      </p>
    </Panel>
  );
}
