"use client";

import { X } from "lucide-react";
import { MONTHS } from "@/lib/hourlyYear";
import { costFactor } from "@/lib/atlas/lcoe";
import { capacityFactor, distance, latitude, LAYERS, longitude, MONTH_DAYS, seasonality, TYPE_YIELD, type Grid } from "@/lib/atlas/maps";
import { useAtlasStore } from "@/lib/atlas/store";
import type { SiteIndex } from "@/lib/atlas/useSite";
import { TextButton } from "../ui";

export const coordinates = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(1)}°${lat < 0 ? "S" : "N"} ${Math.abs(lon).toFixed(1)}°${lon < 0 ? "W" : "E"}`;

/** Every value for one clicked map cell. */
export function CellCard({
  grid,
  cell,
  name,
  extra,
  index,
  onClose,
}: {
  grid: Grid;
  cell: number;
  name: string;
  extra: number | undefined;
  index: SiteIndex | null;
  onClose: () => void;
}) {
  const { costs, conditions, setPlace } = useAtlasStore();
  const { cells } = grid;
  const [lat, lon] = [latitude(grid, cell), longitude(grid, cell)];
  const output = cells.yield[cell] * TYPE_YIELD[conditions.type];
  const daily = cells.months.map((m, k) => (m[cell] * TYPE_YIELD[conditions.type]) / MONTH_DAYS[k]);
  const top = Math.max(...daily);
  const near = index?.sites
    .map((s) => ({ ...s, km: distance(lat, lon, s.lat, s.lon) }))
    .reduce((a, b) => (b.km < a.km ? b : a));

  const rows = [
    ["Capacity factor", LAYERS.cf.format(capacityFactor(output))],
    ["Yearly output", `${Math.round(output).toLocaleString("en-US")} kWh/kWp`],
    ["LCOE, same cost", LAYERS.lcoe.format(costFactor(costs) / output)],
    [
      "LCOE, country financing",
      extra === undefined ? "no data" : `${LAYERS.lcoe.format(costFactor(costs, extra) / output)} (+${extra.toFixed(1)} pts)`,
    ],
    ["Best tilt", LAYERS.tilt.format(cells.tilt[cell])],
    [conditions.type === "farm" ? "Heat loss" : "Heat loss, open farm", LAYERS.heat.format(cells.heat[cell])],
    ["Seasonality", LAYERS.season.format(seasonality(daily.map((d, k) => d * MONTH_DAYS[k])))],
  ];

  return (
    <section aria-label={`Details for ${name}`} className="border border-solar-500/60 bg-night-900 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-[15px] font-semibold text-haze-100">{name}</h3>
          <p className="font-mono text-xs text-haze-400">
            {coordinates(lat, lon)}
            {cells.borrowed[cell] ? " · values from the nearest land cell" : ""}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close details" className="p-1 text-haze-400 hover:text-haze-100">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-haze-400">{label}</dt>
              <dd className="mt-0.5 font-mono text-sm text-haze-100">{value}</dd>
            </div>
          ))}
        </dl>
        <div>
          <div className="text-xs text-haze-400">Average kWh/kWp a day, by month</div>
          <div className="mt-2 flex h-20 items-end gap-[3px]" role="img" aria-label={daily.map((d, m) => `${MONTHS[m]} ${d.toFixed(1)}`).join(", ")}>
            {daily.map((d, m) => (
              <div key={m} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${MONTHS[m]}: ${d.toFixed(1)} kWh`}>
                <div className="w-full rounded-t-[2px] bg-solar-500" style={{ height: `${(d / top) * 78}%` }} />
                <span className="text-[10px] leading-none text-haze-400">{MONTHS[m][0]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {near && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <TextButton
            onClick={() => {
              setPlace(near.id);
              document.getElementById("sun-lab")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            Open {near.name} in the Sun lab
          </TextButton>
          <span className="text-xs text-haze-400">
            {near.km < 30 ? "This is the same area." : `The nearest place with hourly weather, ${Math.round(near.km / 10) * 10} km away.`}
          </span>
        </div>
      )}
    </section>
  );
}
