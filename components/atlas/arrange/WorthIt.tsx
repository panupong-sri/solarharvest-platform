"use client";

import { useState } from "react";
import { ARRANGEMENT_COLOR } from "@/lib/atlas/color";
import { ARRANGEMENTS, breakEven, EXTRA_COST } from "@/lib/atlas/compare";
import { NAMES, worthInsight, type PerArrangement } from "@/lib/atlas/compareInsights";
import type { Arrangement } from "@/lib/atlas/engine";
import { costFactor } from "@/lib/atlas/lcoe";
import { useAtlasStore } from "@/lib/atlas/store";
import { Panel, Slider, TextButton } from "../ui";

const signed = (v: number) => `${v < -0.05 ? "−" : v > 0.05 ? "+" : ""}${Math.abs(v).toFixed(0)}%`;

export function WorthIt({ totals, extraRate }: { totals: PerArrangement; extraRate: number }) {
  const costs = useAtlasStore((s) => s.costs);
  const [assumed, setAssumed] = useState(EXTRA_COST);
  const list = ARRANGEMENTS.filter((a) => totals[a] !== undefined);
  const others = list.filter((a) => a !== "fixed");
  const lcoe = Object.fromEntries(list.map((a) => [a, costFactor({ ...costs, capex: costs.capex * (1 + assumed[a] / 100) }, extraRate) / totals[a]!])) as PerArrangement;
  const limits = Object.fromEntries(others.map((a) => [a, breakEven(costs, totals[a]! / totals.fixed!, extraRate)])) as PerArrangement;
  const top = Math.max(...Object.values(lcoe));

  return (
    <Panel
      title="Is the extra hardware worth it?"
      hint={`LCOE for the chosen place, using the cost sliders above${extraRate ? " and its country financing" : ""}. Extra build costs are assumptions, so set your own.`}
      actions={<TextButton onClick={() => setAssumed(EXTRA_COST)}>Reset</TextButton>}
      insight={worthInsight(lcoe, limits, assumed)}
    >
      <div className="space-y-3">
        {list.map((a) => (
          <div key={a} className="grid grid-cols-[84px_minmax(0,1fr)_88px] items-center gap-3 text-xs">
            <span className="text-haze-300">{NAMES[a]}</span>
            <span className="h-4">
              <span className="block h-full rounded-r-[4px] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(lcoe[a]! / top) * 100}%`, background: ARRANGEMENT_COLOR[a] }} />
            </span>
            <span className="text-right font-mono text-haze-100">{lcoe[a]!.toFixed(2)}¢/kWh</span>
          </div>
        ))}
      </div>
      <div className="mt-6 space-y-5">
        {others.map((a) => (
          <Cost key={a} name={a} value={assumed[a]} limit={limits[a]!} onChange={(v) => setAssumed((s) => ({ ...s, [a]: v }))} />
        ))}
      </div>
    </Panel>
  );
}

function Cost({ name, value, limit, onChange }: { name: Arrangement; value: number; limit: number; onChange: (v: number) => void }) {
  const worth = value <= limit;
  return (
    <div>
      <Slider label={`Build cost against fixed, ${NAMES[name]}`} value={value} display={signed(value)} min={-30} max={100} onChange={onChange} />
      <p className="mt-1.5 text-xs text-haze-400">
        Breaks even at {signed(limit)}. <span className="text-haze-100">{worth ? "✓ Worth it" : "✕ Not worth it"}</span>
      </p>
    </div>
  );
}
