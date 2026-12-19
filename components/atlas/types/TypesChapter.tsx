"use client";

import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { fixedCover, hectaresPerMw, matchingCapex, TYPES } from "@/lib/atlas/compare";
import { typeInsight } from "@/lib/atlas/compareInsights";
import type { SolarType } from "@/lib/atlas/engine";
import { costFactor, defaultCosts } from "@/lib/atlas/lcoe";
import { useAtlasStore } from "@/lib/atlas/store";
import { loadCompare, useNearby, type Compared } from "@/lib/atlas/useMaps";
import { ChapterIntro, Panel, Slider, TextButton } from "../ui";
import { CostStack } from "./CostStack";
import { HeatBubbles } from "./HeatBubbles";
import { TypeDumbbell, TYPE_NAMES, type TypeRow } from "./TypeDumbbell";

const START = Object.fromEntries(TYPES.map((t) => [t, defaultCosts(t).capex])) as Record<SolarType, number>;

export function TypesChapter() {
  const [ref, places, error] = useNearby(loadCompare);
  return (
    <section ref={ref} aria-labelledby="types" className="min-h-[900px] border-t border-night-700">
      <div className="mx-auto max-w-[1480px] px-4 py-10 sm:px-6">
        <ChapterIntro id="types" title="Farm, floating or rooftop?">
          Water keeps panels cool and roofs keep them hot, but the gap in output is only a few percent. Build cost decides most of it. Look for how
          far floating sits from the other two, and what it would take to close the gap.
        </ChapterIntro>
        {places ? <Types places={places} /> : <p className="py-40 text-center text-sm text-haze-400">{error ? `${error}. Reload the page to try again.` : "Loading places…"}</p>}
      </div>
    </section>
  );
}

function Types({ places }: { places: Compared[] }) {
  const { rate, life, financed, place, setCosts } = useAtlasStore(
    useShallow((s) => ({ rate: s.costs.rate, life: s.costs.life, financed: s.financed, place: s.place, setCosts: s.setCosts })),
  );
  const [capex, setCapex] = useState(START);
  const costs = (t: SolarType) => ({ capex: capex[t], om: defaultCosts(t).om, rate, life });
  const total = (p: Compared, t: SolarType) => (t === "farm" ? p.runs.farm.fixed.total : p.runs[t].total);
  const rows = places.map((p): TypeRow => {
    const lcoe = (t: SolarType) => costFactor(costs(t), financed ? p.extra : 0) / total(p, t);
    return { id: p.site.id, name: p.site.name, farm: lcoe("farm"), floating: lcoe("floating"), rooftop: lcoe("rooftop") };
  });
  const here = places.find((p) => p.site.id === place) ?? places[0];
  const mine = rows.find((r) => r.id === here.site.id)!;
  const match = matchingCapex(mine.farm, total(here, "floating"), costs("floating"), financed ? here.extra : 0);
  const above = (v: number) => (v / capex.farm - 1) * 100;
  const hectares = hectaresPerMw(fixedCover(here.site.lat, here.runs.farm.fixed.tilt)) * 10;

  return (
    <>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <TypeDumbbell rows={rows} insight={typeInsight(rows, above(match), above(capex.floating))} />
        <div className="flex min-w-0 flex-col gap-4">
          <CostStack hectares={hectares} place={here.site.name} />
          <Panel title="Change the costs" className="flex-1" hint="Starts from the large plants above. The discount rate is shared with the maps." actions={<TextButton onClick={() => setCapex(START)}>Reset costs</TextButton>}>
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
              {TYPES.map((t) => (
                <Slider key={t} label={`${TYPE_NAMES[t]}, build cost`} value={capex[t]} display={`$${capex[t].toFixed(2)}/Wp`} min={0.2} max={2} step={0.01} onChange={(v) => setCapex((c) => ({ ...c, [t]: v }))} />
              ))}
              <Slider label="Discount rate" value={rate} display={`${rate}%`} min={1} max={15} step={0.5} onChange={(v) => setCosts({ rate: v })} />
            </div>
          </Panel>
        </div>
      </div>
      <div className="mt-4">
        <HeatBubbles places={places} />
      </div>
    </>
  );
}
