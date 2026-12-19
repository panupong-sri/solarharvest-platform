"use client";

import { useState } from "react";
import { COST_COLOR, INK } from "@/lib/atlas/color";
import { COST_GROUPS, costGroups } from "@/lib/atlas/compare";
import { costInsight } from "@/lib/atlas/compareInsights";
import type { ScaleTier } from "@/lib/capex";
import { linear } from "@/components/wiki/figures/kit";
import { Choice, Panel, useWidth } from "../ui";

const SYSTEMS = [
  ["ground", "Solar farm"],
  ["fpv", "Floating"],
  ["rooftop", "Rooftop"],
] as const;
const H = 320;

/** Where the build money goes, from this app's cost model. */
export function CostStack({ hectares, place }: { hectares: number; place: string }) {
  const [ref, width] = useWidth(420);
  const [scale, setScale] = useState<ScaleTier>("large");
  const bars = SYSTEMS.map(([id, name]) => ({ id, name, parts: costGroups(id, scale) }));
  const sum = (v: number[]) => v.reduce((a, x) => a + x, 0);
  const top = Math.max(...bars.map((b) => sum(b.parts)));
  const y = linear(0, top, H - 28, 26);
  const step = width / 3;
  const wide = Math.min(110, step - 18);

  return (
    <Panel
      title="Where the money goes"
      hint="Build cost in dollars per watt, as estimated by this app."
      insight={costInsight(bars[0].parts, bars[1].parts, hectares, place)}
      actions={
        <Choice
          label="Plant size"
          value={scale}
          onChange={setScale}
          options={[
            { value: "small", label: "Small" },
            { value: "medium", label: "Medium" },
            { value: "large", label: "Large" },
          ]}
        />
      }
    >
      <div ref={ref}>
        <svg width={width} height={H} role="img" aria-label={bars.map((b) => `${b.name} $${sum(b.parts).toFixed(2)} per watt: ${b.parts.map((p, i) => `${COST_GROUPS[i]} ${p.toFixed(2)}`).join(", ")}`).join(". ")} className="block">
          {bars.map((b, k) => {
            const x = k * step + (step - wide) / 2;
            const starts = b.parts.map((_, i) => sum(b.parts.slice(0, i)));
            return (
              <g key={b.id}>
                {b.parts.map((p, i) => {
                  const [y0, y1] = [y(starts[i] + p), y(starts[i])];
                  const h = Math.max(0, y1 - y0 - 2);
                  return (
                    <g key={i}>
                      <rect x={x} y={y0} width={wide} height={h} rx={2} fill={COST_COLOR[i]}>
                        <title>{`${COST_GROUPS[i]}: $${p.toFixed(2)}/Wp`}</title>
                      </rect>
                      {h > 15 && (
                        <text x={x + wide / 2} y={y0 + h / 2} dy="0.34em" textAnchor="middle" fontSize={11} fontWeight={600} fill="#060d18" className="pointer-events-none font-mono">
                          {p.toFixed(2)}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text x={x + wide / 2} y={y(sum(b.parts)) - 8} textAnchor="middle" fontSize={13} fontWeight={600} fill="#fff">
                  ${sum(b.parts).toFixed(2)}
                </text>
                <text x={x + wide / 2} y={H - 8} textAnchor="middle" fontSize={12} fill={INK.text}>
                  {b.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-haze-300">
        {COST_GROUPS.map((g, i) => (
          <li key={g} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: COST_COLOR[i] }} />
            {g}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
