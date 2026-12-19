"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { ARRANGEMENTS, COVER, fixedCover } from "@/lib/atlas/compare";
import { NAMES, type PerArrangement } from "@/lib/atlas/compareInsights";
import { angleMap, equatorAzimuth, simulate, type Arrangement, type Site } from "@/lib/atlas/engine";
import { EW_TILT } from "@/lib/atlas/setups";
import { useAtlasStore } from "@/lib/atlas/store";
import { loadCompare, useNearby } from "@/lib/atlas/useMaps";
import { ChapterIntro, Choice } from "../ui";
import { DayRace, type Years } from "./DayRace";
import { LandSlope } from "./LandSlope";
import { Ridgeline } from "./Ridgeline";
import { TrackerGains } from "./TrackerGains";
import { WorthIt } from "./WorthIt";
import { YearClock } from "./YearClock";

export function ArrangementsChapter({ site }: { site: Site }) {
  const { conditions, financed, setConditions } = useAtlasStore(
    useShallow((s) => ({ conditions: s.conditions, financed: s.financed, setConditions: s.setConditions })),
  );
  // Sliders in the Sun lab stay smooth; this chapter follows a moment later.
  const { type, arrangement, cooling, loss, albedo } = useDeferredValue(conditions);
  const [focus, setFocus] = useState<Arrangement | null>(null);
  const [cover, setCover] = useState({ ew: COVER.ew, dual: COVER.dual });
  const [ref, places] = useNearby(loadCompare);
  const roof = type === "rooftop";

  // Losses scale every hour alike, so they never move the best angle.
  const best = useMemo(
    () => angleMap(site, { type, cooling, loss: 0, albedo, tilt: 0, azimuth: 0, arrangement: "fixed" }).best,
    [site, type, cooling, albedo],
  );

  // All four layouts for this place, each at its best, with the bar's settings.
  const { years, totals } = useMemo(() => {
    const base = { type, cooling, loss, albedo, tilt: 0, azimuth: 0 };
    const years: Years = {};
    const totals: PerArrangement = {};
    for (const a of ARRANGEMENTS) {
      if (type === "rooftop" && (a === "single" || a === "dual")) continue;
      const angle = a === "ew" ? { tilt: EW_TILT, azimuth: equatorAzimuth(site.lat) } : { tilt: best.tilt, azimuth: best.azimuth };
      const year = simulate(site, { ...base, ...angle, arrangement: a });
      years[a] = Array.from(year.hourly);
      totals[a] = year.total;
    }
    return { years, totals };
  }, [site, type, cooling, loss, albedo, best]);

  const extra = places?.find((p) => p.site.id === site.id)?.extra;
  const chosen = years[arrangement]!;
  const note = roof ? "Trackers don't fit on a roof" : undefined;

  return (
    <section ref={ref} aria-labelledby="arrangements" className="border-t border-night-700">
      <div className="mx-auto max-w-[1480px] px-4 py-10 sm:px-6">
        <ChapterIntro id="arrangements" title={`Fixed, East-West or tracking in ${site.name}?`}>
          The same panels can stand still, lean both ways or follow the sun. Trackers win on energy per panel, but they need room and cost more. Look
          for how the ranking changes when land or money is the limit. Pick another place or solar type in the bar above.
        </ChapterIntro>
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <DayRace years={years} minute={site.minute} focus={focus} onFocus={setFocus} />
          <LandSlope totals={totals} cover={{ ...cover, fixed: fixedCover(site.lat, best.tilt) }} roof={roof} focus={focus} onFocus={setFocus} onCover={(p) => setCover((c) => ({ ...c, ...p }))} />
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-haze-400">
          <span>Shown in the next two charts</span>
          <Choice
            label="Arrangement shown"
            value={arrangement}
            onChange={(a) => setConditions({ arrangement: a })}
            options={ARRANGEMENTS.map((a) => ({ value: a, label: NAMES[a], disabled: a === "single" || a === "dual" ? note : undefined }))}
          />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <Ridgeline name={arrangement} chosen={chosen} fixed={years.fixed!} minute={site.minute} />
          <YearClock name={arrangement} chosen={chosen} fixed={years.fixed!} />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <TrackerGains />
          <WorthIt totals={totals} extraRate={financed ? (extra ?? 0) : 0} />
        </div>
      </div>
    </section>
  );
}
