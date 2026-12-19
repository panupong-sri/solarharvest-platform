"use client";

import dynamic from "next/dynamic";
import { useDeferredValue, useEffect, useMemo } from "react";
import { Pause, Play } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { ThreeErrorBoundary } from "@/components/threed/ThreeErrorBoundary";
import { angleMap, equatorAzimuth, panelFaces, simulate, sunAngles, sunVector, type Setup, type Site } from "@/lib/atlas/engine";
import { useAtlasStore } from "@/lib/atlas/store";
import { dayLabel, DAYS } from "@/lib/hourlyYear";
import { domeInsight } from "@/lib/atlas/insights";
import { bearing, ChapterIntro, clock, Panel, Slider, TextButton } from "../ui";
import { AngleMap } from "./AngleMap";
import { DayCurve } from "./DayCurve";
import { SkyPlot } from "./SkyPlot";
import { YearMap } from "./YearMap";

const DomeScene = dynamic(() => import("./DomeScene"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-haze-400">Loading 3D view…</div>,
});

/** Top of every kW scale. Fixed, so colours and heights mean the same for all
 * places and designs. Only clear, cold places with very low losses pass it. */
const PEAK = 1.1;
const TYPE_NAME = { farm: "farm", floating: "floating", rooftop: "rooftop" };
const ARRANGEMENT_NAME = { fixed: "Fixed", ew: "East-West", single: "Single-axis", dual: "Dual-axis" };

function designName(s: Setup): string {
  const angle = s.arrangement === "fixed" ? `, ${s.tilt}° facing ${bearing(s.azimuth)}` : s.arrangement === "ew" ? `, ${s.tilt}° tilt` : "";
  return `${ARRANGEMENT_NAME[s.arrangement]} ${TYPE_NAME[s.type]}${angle}`;
}

/** Moves the shared clock while playing: through a day, or through the year at
 * a fixed hour. */
function useClock() {
  const playing = useAtlasStore((s) => s.playing);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      // About 30 steps a second is smooth and leaves time for the charts.
      if (dt >= 0.03) {
        last = now;
        useAtlasStore.setState((s) =>
          s.playing === "day" ? { hour: (s.hour + dt * 2.4) % 24 } : { day: (s.day + Math.max(1, Math.round(dt * 36))) % DAYS },
        );
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
}

function Readout({ label, value, unit, note }: { label: string; value: string; unit: string; note?: string }) {
  return (
    <div>
      <div className="text-xs text-haze-400">{label}</div>
      <div className="mt-0.5 text-2xl font-semibold text-haze-100">
        {value}
        <span className="ml-1 text-sm font-normal text-haze-400">{unit}</span>
      </div>
      {note && <div className="text-xs text-haze-400">{note}</div>}
    </div>
  );
}

function DomePanel({ site, setup }: { site: Site; setup: Setup }) {
  const { day, hour, playing, setTime, setPlaying } = useAtlasStore();
  useClock();
  const sun = sunVector(site, day * 24 + hour);
  const { altitude } = sunAngles(sun);
  const hits = panelFaces(setup, sun).map(({ tilt, azimuth }) => {
    const [t, a] = [(tilt * Math.PI) / 180, (azimuth * Math.PI) / 180];
    return Math.max(0, sun[0] * Math.sin(t) * Math.sin(a) + sun[1] * Math.sin(t) * Math.cos(a) + sun[2] * Math.cos(t));
  });
  const direct = (hits.reduce((s, v) => s + v, 0) / hits.length) * 100;
  const insight = useMemo(() => domeInsight(site, day), [site, day]);
  const toggle = (mode: "day" | "year") => setPlaying(playing === mode ? null : mode);

  return (
    <Panel
      title={`The sun over ${site.name}`}
      hint="Amber arcs are the sun's path each month. Blue loops show one clock hour through the year. Drag to look around."
      insight={insight}
      className="lg:row-span-2"
    >
      <div className="relative -mx-4 h-[380px] sm:-mx-5 sm:h-[460px] lg:h-auto lg:min-h-[460px] lg:flex-1">
        <div className="absolute inset-0">
          <ThreeErrorBoundary>
            <DomeScene site={site} setup={setup} day={day} hour={hour} />
          </ThreeErrorBoundary>
        </div>
        <div className="pointer-events-none absolute top-2 left-4 font-mono text-xs leading-relaxed text-haze-300 sm:left-5">
          {altitude > 0 ? (
            <>
              Sun {altitude.toFixed(0)}° high
              <br />
              Panel catches {direct.toFixed(0)}% of the direct beam
            </>
          ) : (
            "Sun below the horizon"
          )}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex items-end gap-3">
          <TextButton onClick={() => toggle("day")} aria-label={playing === "day" ? "Pause" : "Play the day"} className="p-2">
            {playing === "day" ? <Pause className="size-4" /> : <Play className="size-4" />}
          </TextButton>
          <div className="min-w-0 flex-1">
            <Slider label="Time of day" value={hour} display={clock(hour)} min={0} max={23.9} step={0.1} onChange={(h) => setTime({ hour: h })} />
          </div>
        </div>
        <div className="flex items-end gap-3">
          <TextButton onClick={() => toggle("year")} aria-label={playing === "year" ? "Pause" : "Play the year"} className="p-2">
            {playing === "year" ? <Pause className="size-4" /> : <Play className="size-4" />}
          </TextButton>
          <div className="min-w-0 flex-1">
            <Slider label="Day of year" value={day} display={dayLabel(day)} min={0} max={DAYS - 1} onChange={(d) => setTime({ day: d })} />
          </div>
        </div>
      </div>
    </Panel>
  );
}

export function SunLab({ site }: { site: Site }) {
  const { conditions, angle, baseline, setAngle, setConditions, setBaseline } = useAtlasStore(
    useShallow((s) => ({
      conditions: s.conditions,
      angle: s.angle,
      baseline: s.baseline,
      setAngle: s.setAngle,
      setConditions: s.setConditions,
      setBaseline: s.setBaseline,
    })),
  );
  const { type, arrangement } = conditions;
  const tracking = arrangement === "single" || arrangement === "dual";

  // The map reruns the year about 500 times, so let it trail the sliders.
  const cooling = useDeferredValue(conditions.cooling);
  const albedo = useDeferredValue(conditions.albedo);
  // Losses scale every hour alike, so they only scale the finished map.
  const lossless = useMemo(
    () => angleMap(site, { type, arrangement: arrangement === "ew" ? "ew" : "fixed", cooling, loss: 0, albedo, tilt: 0, azimuth: 0 }),
    [site, type, arrangement, cooling, albedo],
  );
  const map = useMemo(() => {
    const keep = 1 - conditions.loss / 100;
    return { values: lossless.values.map((row) => row.map((v) => v * keep)), best: { ...lossless.best, total: lossless.best.total * keep } };
  }, [lossless, conditions.loss]);

  // East-West pairs are used for dense, low arrays, so start them low: their
  // best yearly angle is usually flat, which says nothing about the layout.
  const followed = arrangement === "ew" ? { tilt: 10, azimuth: equatorAzimuth(site.lat) } : map.best;
  const { tilt, azimuth } = angle ?? followed;
  const setup = useMemo<Setup>(() => ({ ...conditions, tilt, azimuth }), [conditions, tilt, azimuth]);
  const year = useMemo(() => simulate(site, setup), [site, setup]);
  const hourly = useMemo(() => Array.from(year.hourly), [year]);

  const farmBest = useMemo(
    () => angleMap(site, { type: "farm", arrangement: "fixed", cooling: 0, loss: 0, albedo, tilt: 0, azimuth: 0 }).best,
    [site, albedo],
  );
  const reference = useMemo<Setup>(
    () => baseline ?? { type: "farm", arrangement: "fixed", cooling: 0, loss: conditions.loss, albedo: conditions.albedo, tilt: farmBest.tilt, azimuth: farmBest.azimuth },
    [baseline, conditions.loss, conditions.albedo, farmBest],
  );
  const base = useMemo(() => simulate(site, reference), [site, reference]);
  const baseHourly = useMemo(() => Array.from(base.hourly), [base]);
  const versus = (year.total / base.total - 1) * 100;

  return (
    <section aria-labelledby="sun-lab" className="mx-auto max-w-[1480px] px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <ChapterIntro id="sun-lab" title="Sun lab">
          Now pick one place and design for it. Tilt the panel, turn it, add a tracker or move to another climate, and every chart recalculates
          all 8,760 hours of a typical year. Look for how little a small change in angle costs, and how much the season matters.
        </ChapterIntro>
        <div className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
          <Readout label="Yearly output" value={Math.round(year.total).toLocaleString("en-US")} unit="kWh/kWp" />
          <Readout
            label="Against baseline"
            value={`${versus < -0.05 ? "−" : versus > 0.05 ? "+" : ""}${Math.abs(versus).toFixed(1)}`}
            unit="%"
            note={baseline ? "your baseline" : "best fixed farm"}
          />
          <Readout label="Sunlight on panel" value={Math.round(year.irradiation).toLocaleString("en-US")} unit="kWh/m²" />
          <Readout label="Performance ratio" value={((year.total / year.irradiation) * 100).toFixed(0)} unit="%" />
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <DomePanel site={site} setup={setup} />
        <AngleMap map={map} tilt={tilt} azimuth={azimuth} total={year.total} tracking={tracking} pair={arrangement === "ew"} onAngle={setAngle} />
        <Panel title="Panel and conditions" actions={<TextButton disabled={!angle} onClick={() => setAngle(null)}>Reset angle</TextButton>}>
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
            <Slider label="Tilt" value={tilt} display={tracking ? "automatic" : `${tilt}°`} min={0} max={90} disabled={tracking} onChange={(t) => setAngle({ tilt: t, azimuth })} />
            <Slider
              label={arrangement === "ew" ? "Azimuth (pair faces 90° either side)" : "Azimuth"}
              value={azimuth}
              display={tracking ? "automatic" : bearing(azimuth)}
              min={0}
              max={359}
              disabled={tracking}
              onChange={(a) => setAngle({ tilt, azimuth: a })}
            />
            <Slider
              label="Cooling over water"
              value={conditions.cooling}
              display={type === "floating" ? `${conditions.cooling} °C` : "floating only"}
              min={0}
              max={15}
              disabled={type !== "floating"}
              onChange={(v) => setConditions({ cooling: v })}
            />
            <Slider label="System losses" value={conditions.loss} display={`${conditions.loss}%`} min={0} max={30} onChange={(v) => setConditions({ loss: v })} />
            <Slider
              label="Ground reflection"
              value={conditions.albedo}
              display={`${Math.round(conditions.albedo * 100)}%${conditions.albedo >= 0.6 ? " (snow)" : ""}`}
              min={0}
              max={0.8}
              step={0.05}
              onChange={(v) => setConditions({ albedo: v })}
            />
          </div>
        </Panel>
      </div>

      <div className="mt-4">
        <YearMap
          hourly={hourly}
          baseline={baseHourly}
          baselineName={baseline ? designName(baseline) : `best fixed farm, ${reference.tilt}° facing ${bearing(reference.azimuth)}`}
          minute={site.minute}
          peak={PEAK}
          pinned={!!baseline}
          onPin={(pin) => setBaseline(pin ? setup : null)}
        />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <DayCurve hourly={hourly} minute={site.minute} peak={PEAK} />
        <SkyPlot site={site} setup={setup} hourly={hourly} peak={PEAK} />
      </div>
    </section>
  );
}
