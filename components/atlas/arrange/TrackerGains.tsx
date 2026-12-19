"use client";

import { hoverEnd } from "@/lib/pointer";
import { ARRANGEMENT_COLOR, INK } from "@/lib/atlas/color";
import { gainInsight, NAMES } from "@/lib/atlas/compareInsights";
import { useAtlasStore } from "@/lib/atlas/store";
import { loadCompare, useNearby } from "@/lib/atlas/useMaps";
import { linear } from "@/components/wiki/figures/kit";
import { Legend, Panel, useWidth } from "../ui";

const ROW = 25;
const SHOWN = ["ew", "single", "dual"] as const;

/** What each layout gains or loses against fixed panels, in every place. */
export function TrackerGains() {
  const [near, places, error] = useNearby(loadCompare);
  const [ref, width] = useWidth();
  const { place, hoverPlace, setPlace, setHoverPlace } = useAtlasStore();
  const rows = (places ?? [])
    .map(({ site, runs }) => ({
      id: site.id,
      name: site.name,
      gain: Object.fromEntries(SHOWN.map((a) => [a, (runs.farm[a].total / runs.farm.fixed.total - 1) * 100])) as Record<(typeof SHOWN)[number], number>,
    }))
    .sort((a, b) => b.gain.single - a.gain.single);
  const left = width < 480 ? 116 : 136;
  const x = linear(-30, 45, left, width - 14);
  const H = 24 + Math.max(19, rows.length) * ROW;

  return (
    <div ref={near} className="grid min-w-0">
      <Panel
        title="Where do trackers pay off?"
        hint="Yearly output against fixed panels at their best angle, for a solar farm in every Sun lab place. Click a place to open it everywhere."
        insight={rows.length ? gainInsight(rows.map((r) => ({ name: r.name, gain: r.gain.single }))) : undefined}
      >
        <div ref={ref} style={{ minHeight: H }}>
          {!places && <p className="py-20 text-center text-sm text-haze-400">{error ? `${error}. Reload the page to try again.` : "Loading places…"}</p>}
          {places && (
            <svg width={width} height={H} className="block" {...hoverEnd(() => setHoverPlace(null))}>
              {(width < 480 ? [-30, 0, 30] : [-30, -15, 0, 15, 30, 45]).map((v) => (
                <g key={v}>
                  <line x1={x(v)} x2={x(v)} y1={20} y2={H} stroke={v ? INK.grid : INK.muted} />
                  <text x={x(v)} y={12} textAnchor={v === 45 ? "end" : "middle"} fontSize={11} fill={INK.muted} className="font-mono">
                    {v > 0 ? `+${v}%` : v < 0 ? `−${-v}%` : "fixed"}
                  </text>
                </g>
              ))}
              {rows.map((r, i) => {
                const on = r.id === place;
                return (
                  <g
                    key={r.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${r.name}: ${SHOWN.map((a) => `${NAMES[a]} ${r.gain[a].toFixed(0)}%`).join(", ")}`}
                    transform={`translate(0,${24 + i * ROW})`}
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
                    <line x1={x(r.gain.ew)} x2={x(r.gain.dual)} y1={ROW / 2} y2={ROW / 2} stroke={INK.axis} strokeWidth={2} />
                    {SHOWN.map((a) => (
                      <circle key={a} cx={x(r.gain[a])} cy={ROW / 2} r={5.5} fill={ARRANGEMENT_COLOR[a]} stroke={INK.surface} strokeWidth={2}>
                        <title>{`${NAMES[a]}: ${r.gain[a] > 0 ? "+" : "−"}${Math.abs(r.gain[a]).toFixed(1)}%`}</title>
                      </circle>
                    ))}
                  </g>
                );
              })}
            </svg>
          )}
        </div>
        <div className="mt-3">
          <Legend items={SHOWN.map((a) => ({ id: a, name: NAMES[a], color: ARRANGEMENT_COLOR[a] }))} />
        </div>
      </Panel>
    </div>
  );
}
