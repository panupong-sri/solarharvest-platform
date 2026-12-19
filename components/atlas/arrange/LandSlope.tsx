"use client";

import { ARRANGEMENT_COLOR, INK } from "@/lib/atlas/color";
import { ARRANGEMENTS, COVER, COVER_LIMITS, perHectare } from "@/lib/atlas/compare";
import { landInsight, NAMES, type PerArrangement } from "@/lib/atlas/compareInsights";
import type { Arrangement } from "@/lib/atlas/engine";
import { linear } from "@/components/wiki/figures/kit";
import { Panel, Slider, useWidth } from "../ui";

const H = 330;
const M = { t: 40, b: 14 };

export type Cover = { fixed: number; ew: number; dual: number };

/** The same four layouts ranked twice: by panel and by land. */
export function LandSlope({
  totals,
  cover,
  roof,
  focus,
  onFocus,
  onCover,
}: {
  totals: PerArrangement;
  cover: Cover;
  roof: boolean;
  focus: Arrangement | null;
  onFocus: (a: Arrangement | null) => void;
  onCover: (patch: Partial<Cover>) => void;
}) {
  const [ref, width] = useWidth(420);
  const list = ARRANGEMENTS.filter((a) => totals[a] !== undefined);
  const covers = { ...cover, single: COVER.single };
  const land = Object.fromEntries(list.map((a) => [a, perHectare(totals[a]!, covers[a])])) as PerArrangement;
  const rows = list.map((a) => ({ a, left: (totals[a]! / totals.fixed!) * 100, right: (land[a]! / land.fixed!) * 100 }));
  const all = rows.flatMap((r) => [r.left, r.right]);
  const y = linear(Math.min(...all), Math.max(...all), H - M.b, M.t);
  const [x0, x1] = [width < 400 ? 118 : 150, width - (116)];
  const spread = (key: "left" | "right") => {
    // Keep labels 16 px apart, working down from the top.
    const order = [...rows].sort((a, b) => b[key] - a[key]);
    const out: PerArrangement = {};
    let last = -Infinity;
    for (const r of order) out[r.a] = last = Math.max(y(r[key]), last + 16);
    const over = last - (H - 4);
    if (over > 0) for (const r of order) out[r.a]! -= over;
    return out;
  };
  const [ly, ry] = [spread("left"), spread("right")];

  return (
    <Panel
      title="Best per panel, or best per hectare?"
      hint={`Left: energy from each kWp. Right: energy from each hectare of ${roof ? "roof" : "ground"}. Fixed rows are 100.`}
      insight={landInsight(totals, land)}
    >
      <div ref={ref}>
        <svg width={width} height={H} role="img" aria-label={rows.map((r) => `${NAMES[r.a]}: ${r.left.toFixed(0)} per panel, ${r.right.toFixed(0)} per hectare`).join(". ")} className="block" onPointerLeave={() => onFocus(null)}>
          {[x0, x1].map((x, i) => (
            <g key={i}>
              <line x1={x} x2={x} y1={M.t - 12} y2={H - M.b + 8} stroke={INK.axis} />
              <text x={x} y={14} textAnchor="middle" fontSize={12} fill={INK.text}>
                {i ? "Per hectare" : "Per panel"}
              </text>
            </g>
          ))}
          {rows.map(({ a, left, right }) => {
            const dim = focus && focus !== a ? 0.25 : 1;
            return (
              <g key={a} opacity={dim} onPointerEnter={() => onFocus(a)}>
                <line x1={x0} x2={x1} y1={y(left)} y2={y(right)} stroke="transparent" strokeWidth={16} />
                <line x1={x0} x2={x1} y1={y(left)} y2={y(right)} stroke={ARRANGEMENT_COLOR[a]} strokeWidth={focus === a ? 4 : 2.5} strokeDasharray={a === "fixed" ? "5 4" : undefined} />
                <circle cx={x0} cy={y(left)} r={5} fill={ARRANGEMENT_COLOR[a]} stroke={INK.surface} strokeWidth={2} />
                <circle cx={x1} cy={y(right)} r={5} fill={ARRANGEMENT_COLOR[a]} stroke={INK.surface} strokeWidth={2} />
                <text x={x0 - 12} y={ly[a]} dy="0.32em" textAnchor="end" fontSize={12} fill="#e9eff8">
                  {NAMES[a]} <tspan className="font-mono">{left.toFixed(0)}</tspan>
                </text>
                <text x={x1 + 12} y={ry[a]} dy="0.32em" fontSize={12} fill="#e9eff8" className="font-mono">
                  {right.toFixed(0)}
                  <tspan fill={INK.muted}> {Math.round(land[a]!).toLocaleString("en-US")} MWh</tspan>
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        <Slider label="Ground covered, East-West" value={cover.ew} display={`${Math.round(cover.ew * 100)}%`} min={0.5} max={0.95} step={0.05} onChange={(ew) => onCover({ ew })} />
        <Slider label="Ground covered, dual-axis" value={cover.dual} display={`${Math.round(cover.dual * 100)}%`} min={0.05} max={0.3} step={0.01} disabled={roof} onChange={(dual) => onCover({ dual })} />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-haze-400">
        Fixed rows cover {Math.round(cover.fixed * 100)}% here,{" "}
        {cover.fixed > COVER_LIMITS[0] ? "spaced to clear the winter sun." : "which accepts some winter shade to save land."}{!roof && ` Single-axis rows cover ${COVER.single * 100}%.`}
      </p>
    </Panel>
  );
}
