"use client";

import { useAtlasStore } from "@/lib/atlas/store";
import { useChapterLinks } from "@/lib/atlas/useChapterLinks";
import { useSite } from "@/lib/atlas/useSite";
import { ControlBar } from "./ControlBar";
import { PlatformHero } from "./PlatformHero";
import { ArrangementsChapter } from "./arrange/ArrangementsChapter";
import { SourcesChapter } from "./SourcesChapter";
import { TypesChapter } from "./types/TypesChapter";
import { ThailandChapter } from "./maps/ThailandChapter";
import { WorldChapter } from "./maps/WorldChapter";
import { SunLab } from "./sunlab/SunLab";

const signed = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v)}`;

export function AtlasPage() {
  useChapterLinks();
  const place = useAtlasStore((s) => s.place);
  const { site, index, error } = useSite(place);

  return (
    <>
      <PlatformHero />
      <div className="mx-auto max-w-[1480px] px-4 pt-10 pb-8 sm:px-6">
        <h2 id="atlas" className="scroll-mt-28 text-3xl leading-tight font-semibold text-haze-100 sm:text-4xl">
          Solar Atlas
        </h2>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-haze-300">
          Where in the world is solar power cheap, and what changes it? Start with the globe, zoom in on Thailand, design a panel for one
          place, then compare layouts and types of plant.
        </p>
      </div>
      <ControlBar index={index} />
      <WorldChapter index={index} />
      <ThailandChapter index={index} />
      {site && (
        <p className="mx-auto max-w-[1480px] border-t border-night-700 px-4 pt-10 text-sm text-haze-400 sm:px-6">
          <span className="text-haze-100">
            {site.name === site.country ? site.name : `${site.name}, ${site.country}`}
          </span>{" "}
          · {site.climate} · {site.ghi.toLocaleString("en-US")} kWh/m² of sunlight a year on flat ground · {signed(site.temp)} °C average
        </p>
      )}
      {error && (
        <p role="alert" className="mx-auto max-w-[1480px] px-4 py-6 text-sm text-solar-300 sm:px-6">
          {error}. Check your connection and choose a place again.
        </p>
      )}
      {site ? <SunLab site={site} /> : !error && <p className="px-6 py-24 text-center text-sm text-haze-400">Loading weather data…</p>}
      {site && <ArrangementsChapter site={site} />}
      <TypesChapter />
      <SourcesChapter index={index} />
    </>
  );
}
