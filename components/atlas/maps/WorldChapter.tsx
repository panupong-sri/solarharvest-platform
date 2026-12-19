"use client";

import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { geoEqualEarth } from "d3-geo";
import { useShallow } from "zustand/react/shallow";
import { costFactor } from "@/lib/atlas/lcoe";
import { worldInsight } from "@/lib/atlas/insights";
import {
  areas,
  capacityFactor,
  countryMeans,
  heatNote,
  latitude,
  LAYERS,
  layerValues,
  longitude,
  ownerFactors,
  position,
  TYPE_YIELD,
  type Country,
} from "@/lib/atlas/maps";
import { useAtlasStore } from "@/lib/atlas/store";
import { loadWorld, useNearby } from "@/lib/atlas/useMaps";
import type { SiteIndex } from "@/lib/atlas/useSite";
import { ChapterIntro, Panel, useWidth } from "../ui";
import { CellCard, coordinates } from "./CellCard";
import { CostPanel, LayerControls } from "./controls";
import { CountryScatter } from "./CountryScatter";
import { DataTable } from "./DataTable";
import { HistogramKey } from "./HistogramKey";
import { LatitudeMonths, LatitudeProfile } from "./LatitudeCharts";
import { MapCanvas } from "./MapCanvas";

type Loaded = Awaited<ReturnType<typeof loadWorld>>;
/** Latitudes at the top and bottom edge. */
const EDGES = [81, -56.5] as const;

export function WorldChapter({ index }: { index: SiteIndex | null }) {
  const [ref, loaded, error] = useNearby(loadWorld);
  return (
    <section ref={ref} aria-labelledby="world" className="mx-auto min-h-[720px] max-w-[1480px] px-4 py-10 sm:px-6">
      <ChapterIntro id="world" title="Where in the world is solar cheap?">
        First look at sunlight alone with the capacity factor, then switch to LCOE, the cost of each kWh. With the same cost everywhere the two
        maps are mirror images. Turn on country financing and they part: many of the sunniest places pay the most to borrow.
      </ChapterIntro>
      {loaded ? <World {...loaded} index={index} /> : <p className="py-40 text-center text-sm text-haze-400">{error ? `${error}. Reload the page to try again.` : "Loading the world map…"}</p>}
    </section>
  );
}

function World({ data, finance, outline, index }: Loaded & { index: SiteIndex | null }) {
  const { layer, financed, conditions, place, hoverPlace, ...store } = useAtlasStore(
    useShallow(({ layer, financed, conditions, costs, place, hoverPlace }) => ({ layer, financed, conditions, costs, place, hoverPlace })),
  );
  // Redrawing may trail the cost sliders, so they stay smooth.
  const costs = useDeferredValue(store.costs);
  const { type } = conditions;
  const [box, full] = useWidth(1000);
  const [cell, setCell] = useState<number | null>(null);
  const [country, setCountry] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [pick, setPick] = useState<{ layer: string; part: [number, number] } | null>(null);
  // A filter belongs to the layer it was drawn on.
  const part = pick?.layer === layer ? pick.part : null;

  const wide = full > 760;
  const width = wide ? full - 184 : full;
  const { projection, height } = useMemo(() => {
    const projection = geoEqualEarth().fitWidth(width, { type: "Sphere" });
    const [tx, ty] = projection.translate();
    const top = projection([0, EDGES[0]])![1];
    const height = Math.round(projection([0, EDGES[1]])![1] - top);
    return { projection: projection.translate([tx, ty - top]), height };
  }, [width]);

  const weights = useMemo(() => areas(data), [data]);
  const lats = useMemo(() => data.cells.row.map((_, i) => latitude(data, i)), [data]);
  const countries = useMemo(() => countryMeans(data, finance), [data, finance]);
  const extras = useMemo(() => countries.map((c) => c.extra), [countries]);
  const factors = useMemo(() => ownerFactors(costs, financed ? extras : null, countries.length), [costs, financed, extras, countries]);
  const values = useMemo(() => layerValues(data, layer, type, factors), [data, layer, type, factors]);
  const insight = useMemo(() => {
    const plain = layer === "lcoe" && financed ? layerValues(data, layer, type, ownerFactors(costs, null, countries.length)) : values;
    return worldInsight({ layer, values, plain, weights, lats, countries, financed });
  }, [data, layer, type, costs, financed, countries, values, weights, lats]);

  const { range } = LAYERS[layer];
  const { owner } = data.cells;
  const shown = useMemo(() => {
    if (country !== null) return (i: number) => owner[i] === country;
    if (!part) return null;
    return (i: number) => {
      const t = position(layer, values[i], range);
      return t >= part[0] && (t < part[1] || part[1] === 1);
    };
  }, [country, part, owner, layer, values, range]);

  const scale = TYPE_YIELD[type];
  const lcoe = countries.map((c) => factors[c.index] / (c.yield * scale));
  const yOf = useCallback((lat: number) => projection([0, lat])![1], [projection]);
  const ranked = (c: Country, extra: number | undefined) => (extra === undefined ? NaN : costFactor(costs, extra) / (c.yield * scale));

  return (
    <>
      <div className="mt-6">
        <LayerControls />
      </div>
      <div className="mt-4">
        <Panel title={LAYERS[layer].name} hint={`${LAYERS[layer].about}${layer === "heat" ? heatNote(type) : ""} Hover or tap for values and click for details. Dots are the Sun lab places, and the chosen one is blue.`} insight={insight}>
          <div ref={box} className="min-w-0">
            <div className="flex gap-4">
              <MapCanvas
                grid={data}
                outline={outline}
                projection={projection}
                width={width}
                height={height}
                values={values}
                layer={layer}
                range={range}
                shown={shown}
                label={`World map of ${LAYERS[layer].name.toLowerCase()}. The table below lists every country.`}
                hovered={cell}
                onHover={setCell}
                onPick={setPinned}
                tooltip={(i) => (
                  <>
                    <div className="font-semibold text-haze-100">{data.countries[owner[i]].name}</div>
                    <div className="font-mono text-sm text-haze-100">{Number.isFinite(values[i]) ? LAYERS[layer].format(values[i]) : "No financing data"}</div>
                    <div className="font-mono text-haze-400">{coordinates(lats[i], longitude(data, i))}</div>
                  </>
                )}
              >
                {index?.sites.map((s) => {
                  const [x, y] = projection([s.lon, s.lat])!;
                  const on = s.id === (hoverPlace ?? place);
                  return (
                    <g key={s.id}>
                      <circle cx={x} cy={y} r={on ? 4.5 : wide ? 3 : 1.8} fill={on ? "#3b87d0" : "#fff"} stroke={on ? "#fff" : "#060d18"} strokeWidth={wide || on ? 1.5 : 1} />
                      {s.id === hoverPlace && (
                        <text x={x} y={y - 9} textAnchor="middle" fontSize={12} fontWeight={600} fill="#fff" stroke="#060d18" strokeWidth={3} paintOrder="stroke">
                          {s.name}
                        </text>
                      )}
                    </g>
                  );
                })}
                {pinned !== null && <Pin at={projection([longitude(data, pinned), lats[pinned]])!} />}
              </MapCanvas>
              {wide && <LatitudeProfile grid={data} values={values} layer={layer} range={range} yOf={yOf} height={height} />}
            </div>
          </div>
          <div className="mt-4">
            <HistogramKey layer={layer} values={values} weights={weights} range={range} pick={part} onPick={(p) => setPick(p && { layer, part: p })} />
          </div>
          {financed && layer === "lcoe" && <p className="mt-1 text-xs text-haze-400">Striped countries have no financing estimate.</p>}
        </Panel>
      </div>
      {pinned !== null && (
        <div className="mt-4">
          <CellCard grid={data} cell={pinned} name={data.countries[owner[pinned]].name} extra={countries[owner[pinned]].extra} index={index} onClose={() => setPinned(null)} />
        </div>
      )}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <CountryScatter countries={countries} same={costFactor(costs)} lcoe={lcoe} hovered={country} onHover={setCountry} />
        <div className="grid min-w-0 gap-4">
          <CostPanel />
          <LatitudeMonths grid={data} />
        </div>
      </div>
      <DataTable
        summary="Show every country as a table"
        rows={countries}
        columns={[
          { label: "Country", value: (c) => c.name },
          { label: "Capacity factor", value: (c) => capacityFactor(c.yield * scale), show: (c) => LAYERS.cf.format(capacityFactor(c.yield * scale)) },
          { label: "LCOE, same cost", value: (c) => ranked(c, 0), show: (c) => LAYERS.lcoe.format(ranked(c, 0)) },
          { label: "LCOE, country financing", value: (c) => ranked(c, c.extra), show: (c) => LAYERS.lcoe.format(ranked(c, c.extra)) },
          { label: "Financing, extra points", value: (c) => c.extra ?? NaN, show: (c) => `+${c.extra?.toFixed(1)}` },
          { label: type === "farm" ? "Heat loss" : "Heat loss, open farm", value: (c) => c.heat, show: (c) => LAYERS.heat.format(c.heat) },
          { label: "Seasonality", value: (c) => c.season, show: (c) => LAYERS.season.format(c.season) },
        ]}
      />
    </>
  );
}

export function Pin({ at: [x, y] }: { at: [number, number] }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <circle r={8} fill="none" stroke="#060d18" strokeWidth={4} />
      <circle r={8} fill="none" stroke="#fff" strokeWidth={2} />
    </g>
  );
}
