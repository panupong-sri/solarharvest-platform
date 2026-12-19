"use client";

import { useEffect, useMemo, useRef } from "react";
import { css, glow, GLOW_GRADIENT, INK } from "@/lib/atlas/color";
import { panelFaces, sunAngles, sunVector, type Setup, type Site } from "@/lib/atlas/engine";
import { useAtlasStore } from "@/lib/atlas/store";
import { dayLabel, MONTH_START, MONTHS } from "@/lib/hourlyYear";
import { skyInsight } from "@/lib/atlas/insights";
import { path } from "@/components/wiki/figures/kit";
import { clock, Panel, ScaleKey } from "../ui";

const SIZE = 360;
const C = SIZE / 2;
const RADIUS = C - 24;

/** Sky seen from below the dome: straight up in the middle, horizon at the rim. */
function place(altitude: number, azimuth: number): [number, number] {
  const r = ((90 - altitude) / 90) * RADIUS;
  const a = (azimuth * Math.PI) / 180;
  return [C + Math.sin(a) * r, C - Math.cos(a) * r];
}

function arc(site: Site, day: number): string {
  const runs: [number, number][][] = [[]];
  for (let q = 0; q <= 96; q++) {
    const { altitude, azimuth } = sunAngles(sunVector(site, day * 24 + q / 4));
    if (altitude >= 0) runs[runs.length - 1].push(place(altitude, azimuth));
    else if (runs[runs.length - 1].length) runs.push([]);
  }
  return runs.map(path).join("");
}

export function SkyPlot({ site, setup, hourly, peak }: { site: Site; setup: Setup; hourly: number[]; peak: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { day, hour } = useAtlasStore();

  const dots = useMemo(
    () =>
      Array.from(site.lit, (i) => {
        const { altitude, azimuth } = sunAngles([site.east[i], site.north[i], site.up[i]]);
        return altitude > 0 ? { i, at: place(altitude, azimuth) } : null;
      }).filter((d) => d !== null),
    [site],
  );

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    for (const { i, at } of dots) {
      ctx.fillStyle = css(glow(hourly[i] / peak));
      ctx.beginPath();
      ctx.arc(at[0], at[1], 2.1, 0, 7);
      ctx.fill();
    }
  }, [dots, hourly, peak]);

  const insight = useMemo(() => skyInsight(site, hourly), [site, hourly]);
  const solstices = useMemo(
    () => [5, 11].map((m) => ({ d: arc(site, MONTH_START[m] + 20), label: `21 ${MONTHS[m]}`, day: MONTH_START[m] + 20 })),
    [site],
  );
  const today = useMemo(() => arc(site, day), [site, day]);
  const vec = sunVector(site, day * 24 + hour);
  const sun = sunAngles(vec);

  return (
    <Panel
      title="Where in the sky your energy comes from"
      insight={insight}
      hint="Each dot is one hour of the year at the sun's position, coloured by output. The centre is straight up and the rim is the horizon."
    >
      <div className="relative mx-auto w-full max-w-[400px]">
        <canvas ref={canvas} width={SIZE * 2} height={SIZE * 2} className="block h-auto w-full" />
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 h-full w-full" role="img" aria-label={`Sun path on ${dayLabel(day)} in ${site.name}`}>
          {[0, 30, 60].map((alt) => (
            <g key={alt}>
              <circle cx={C} cy={C} r={((90 - alt) / 90) * RADIUS} fill="none" stroke={alt ? INK.grid : INK.axis} />
              {alt > 0 && (
                <text x={C + 4} y={C + (site.lat >= 0 ? -1 : 1) * ((90 - alt) / 90) * RADIUS + (site.lat >= 0 ? 12 : -4)} fontSize={10} fill={INK.muted} className="font-mono max-sm:text-[13px]">
                  {alt}°
                </text>
              )}
            </g>
          ))}
          {["N", "E", "S", "W"].map((l, i) => {
            const a = (i * Math.PI) / 2;
            return (
              <text key={l} x={C + Math.sin(a) * (RADIUS + 13)} y={C - Math.cos(a) * (RADIUS + 13)} dy="0.34em" textAnchor="middle" fontSize={12} fontWeight={600} fill={INK.text} className="max-sm:text-[14px]">
                {l}
              </text>
            );
          })}
          {solstices.map((s) => (
            <path key={s.label} d={s.d} fill="none" stroke={INK.muted} strokeWidth={1} strokeDasharray="3 3">
              <title>{s.label}</title>
            </path>
          ))}
          <path d={today} fill="none" stroke="#e9eff8" strokeWidth={2} />
          {panelFaces(setup, vec).map((f) => {
            const [px, py] = place(90 - f.tilt, f.azimuth);
            return (
              <g key={f.azimuth} stroke="#8ab8e3" strokeWidth={2} fill="none">
                <circle cx={px} cy={py} r={7} />
                <path d={`M${px - 11},${py}h7M${px + 4},${py}h7M${px},${py - 11}v7M${px},${py + 4}v7`} />
              </g>
            );
          })}
          {sun.altitude > 0 && (
            <circle cx={place(sun.altitude, sun.azimuth)[0]} cy={place(sun.altitude, sun.azimuth)[1]} r={7} fill="#ffd27a" stroke={INK.surface} strokeWidth={2} />
          )}
        </svg>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[11px] text-haze-400">
        <ScaleKey gradient={GLOW_GRADIENT} from="0" to={`${peak.toFixed(1)} kW`} />
        <span className="flex items-center gap-3">
          <span className="text-[#8ab8e3]">⌖ panel faces here</span>
          <span className="text-[#ffd27a]">● sun at {clock(hour)}</span>
        </span>
      </div>
    </Panel>
  );
}
