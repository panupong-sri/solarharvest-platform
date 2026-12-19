"use client";

import { costFactor } from "@/lib/atlas/lcoe";
import { LAYERS, type Layer } from "@/lib/atlas/maps";
import { useAtlasStore } from "@/lib/atlas/store";
import { Choice, Panel, Slider, TextButton } from "../ui";

/** What the maps show. One choice drives both chapters. */
export function LayerControls() {
  const { layer, financed, setLayer, setFinanced } = useAtlasStore();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Choice label="Map layer" value={layer} onChange={setLayer} options={(Object.keys(LAYERS) as Layer[]).map((value) => ({ value, label: LAYERS[value].name }))} />
      {layer === "lcoe" && (
        <Choice
          label="Financing"
          value={financed ? "country" : "same"}
          onChange={(v) => setFinanced(v === "country")}
          options={[
            { value: "same", label: "Same cost everywhere" },
            { value: "country", label: "Country financing" },
          ]}
        />
      )}
    </div>
  );
}

const TYPE_NAME = { farm: "large solar farm", floating: "large floating farm", rooftop: "large rooftop system" };

export function CostPanel({ className }: { className?: string }) {
  const { costs, conditions, setCosts, resetCosts } = useAtlasStore();
  const now = costFactor(costs);
  const change = (to: number) => `${Math.abs((to / now - 1) * 100).toFixed(0)}%`;
  return (
    <Panel
      title="What it costs to build and run"
      hint={`Starts from this app's estimate for a ${TYPE_NAME[conditions.type]}. These change LCOE only.`}
      actions={<TextButton onClick={resetCosts}>Reset costs</TextButton>}
      insight={`Cutting the build cost by 10% lowers LCOE by ${change(costFactor({ ...costs, capex: costs.capex * 0.9 }))}. One more point on the discount rate raises it by ${change(costFactor(costs, 1))}. Solar is nearly all paid up front, so cheap money matters as much as cheap panels.`}
      className={className}
    >
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
        <Slider label="Build cost" value={costs.capex} display={`$${costs.capex.toFixed(2)}/Wp`} min={0.2} max={2} step={0.01} onChange={(capex) => setCosts({ capex })} />
        <Slider label="Running cost" value={costs.om} display={`$${costs.om.toFixed(1)}/kWp a year`} min={2} max={40} step={0.5} onChange={(om) => setCosts({ om })} />
        <Slider label="Discount rate" value={costs.rate} display={`${costs.rate}%`} min={1} max={15} step={0.5} onChange={(rate) => setCosts({ rate })} />
        <Slider label="Lifetime" value={costs.life} display={`${costs.life} years`} min={10} max={40} onChange={(life) => setCosts({ life })} />
      </div>
    </Panel>
  );
}
