"use client";

import { hoverEnd } from "@/lib/pointer";
import { useDeferredValue, useMemo, useState } from "react";
import { geoMercator } from "d3-geo";
import { useShallow } from "zustand/react/shallow";
import { costFactor } from "@/lib/atlas/lcoe";
import { thailandInsight } from "@/lib/atlas/insights";
import { areas, capacityFactor, heatNote, latitude, LAYERS, layerValues, longitude, ownerFactors, position, seasonality, TYPE_YIELD, type Province } from "@/lib/atlas/maps";
import { useAtlasStore } from "@/lib/atlas/store";
import { loadThailand, useNearby } from "@/lib/atlas/useMaps";
import type { SiteIndex } from "@/lib/atlas/useSite";
import { ChapterIntro, Panel, useWidth } from "../ui";
import { CellCard } from "./CellCard";
import { CostPanel, LayerControls } from "./controls";
import { DataTable } from "./DataTable";
import { HistogramKey } from "./HistogramKey";
import { MapCanvas } from "./MapCanvas";
import { ProvinceSwarm } from "./ProvinceSwarm";
import { Pin } from "./WorldChapter";

type Loaded = Awaited<ReturnType<typeof loadThailand>>;

export function ThailandChapter({ index }: { index: SiteIndex | null }) {
  const [ref, loaded, error] = useNearby(loadThailand);
  return (
    <section ref={ref} aria-labelledby="thailand" className="min-h-[900px] border-t border-night-700">
      <div className="mx-auto max-w-[1480px] px-4 py-10 sm:px-6">
        <ChapterIntro id="thailand" title="Thailand up close">
          The same maps at a finer scale, about 27 km a cell. Colours are stretched to Thailand&apos;s own range, so small differences show up. Look
          for the bright northeastern plateau, and the cloudier mountains and coasts.
        </ChapterIntro>
        {loaded ? <Thailand {...loaded} index={index} /> : <p className="py-40 text-center text-sm text-haze-400">{error ? `${error}. Reload the page to try again.` : "Loading the Thailand map…"}</p>}
      </div>
    </section>
  );
}

function Thailand({ data, finance, outline, index }: Loaded & { index: SiteIndex | null }) {
  const { layer, financed, conditions, place, hoverPlace, ...store } = useAtlasStore(
    useShallow(({ layer, financed, conditions, costs, place, hoverPlace }) => ({ layer, financed, conditions, costs, place, hoverPlace })),
  );
  // Redrawing may trail the cost sliders, so they stay smooth.
  const costs = useDeferredValue(store.costs);
  const { type } = conditions;
  const { provinces, cells } = data;
  const [box, full] = useWidth(420);
  const [cell, setCell] = useState<number | null>(null);
  const [province, setProvince] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [pick, setPick] = useState<{ layer: string; part: [number, number] } | null>(null);
  const part = pick?.layer === layer ? pick.part : null;

  const width = Math.min(full, 460);
  const height = Math.round(width * 1.78);
  const projection = useMemo(() => geoMercator().fitExtent([[4, 4], [width - 4, height - 4]], outline.land), [width, height, outline]);

  const extra = finance.extra.THA;
  const factor = costFactor(costs, financed ? extra : 0);
  const values = useMemo(
    () => layerValues(data, layer, type, ownerFactors(costs, financed ? provinces.map(() => extra) : null, provinces.length)),
    [data, layer, type, costs, financed, provinces, extra],
  );
  const weights = useMemo(() => areas(data), [data]);
  const scale = TYPE_YIELD[type];
  const valueOf = useMemo(
    () =>
      (p: Province): number =>
        ({
          cf: capacityFactor(p.yield * scale),
          lcoe: factor / (p.yield * scale),
          season: seasonality(p.months),
          heat: p.heat,
          tilt: p.tilt,
        })[layer],
    [layer, scale, factor],
  );
  const averages = useMemo(() => provinces.map(valueOf), [provinces, valueOf]);
  // Stretched to what Thailand has, leaving out the few most extreme cells.
  const range = useMemo((): [number, number] => {
    const sorted = [...values].sort((a, b) => a - b);
    return [sorted[Math.floor(sorted.length * 0.01)], sorted[Math.ceil(sorted.length * 0.99) - 1]];
  }, [values]);

  const { owner } = cells;
  const shown = useMemo(() => {
    if (province !== null) return (i: number) => owner[i] === province;
    if (!part) return null;
    return (i: number) => {
      const t = position(layer, values[i], range);
      return t >= part[0] && (t < part[1] || part[1] === 1);
    };
  }, [province, part, owner, layer, values, range]);

  const { better, format } = LAYERS[layer];
  const order = provinces.map((p, i) => ({ p, i, v: averages[i] })).sort((a, b) => (better === "low" ? a.v - b.v : b.v - a.v));
  const thai = index?.sites.filter((s) => s.country === "Thailand") ?? [];

  return (
    <>
      <div className="mt-6">
        <LayerControls />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,500px)_minmax(0,1fr)]">
        <Panel title={`${LAYERS[layer].name} in Thailand`} hint={`${LAYERS[layer].about}${layer === "heat" ? heatNote(type) : ""} Click a cell for details.`} insight={thailandInsight(provinces, layer, valueOf)}>
          <div ref={box} className="min-w-0">
            <div className="mx-auto" style={{ width }}>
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
                label={`Thailand map of ${LAYERS[layer].name.toLowerCase()}. The table below lists every province.`}
                hovered={cell}
                onHover={setCell}
                onPick={setPinned}
                tooltip={(i) => (
                  <>
                    <div className="font-semibold text-haze-100">
                      {provinces[owner[i]].name} <span className="font-normal">{provinces[owner[i]].thai}</span>
                    </div>
                    <div className="font-mono text-sm text-haze-100">{format(values[i])}</div>
                    <div className="text-haze-400">Province average {format(averages[owner[i]])}</div>
                  </>
                )}
              >
                {thai.map((s) => {
                  const [x, y] = projection([s.lon, s.lat])!;
                  const end = x > width - 90;
                  return (
                    <g key={s.id}>
                      <circle cx={x} cy={y} r={s.id === (hoverPlace ?? place) ? 5 : 3.5} fill={s.id === (hoverPlace ?? place) ? "#3b87d0" : "#fff"} stroke={s.id === (hoverPlace ?? place) ? "#fff" : "#060d18"} strokeWidth={1.5} />
                      <text x={x + (end ? -7 : 7)} y={y} dy="0.32em" textAnchor={end ? "end" : "start"} fontSize={11} fill="#fff" stroke="#060d18" strokeWidth={3} paintOrder="stroke">
                        {s.name}
                      </text>
                    </g>
                  );
                })}
                {pinned !== null && <Pin at={projection([longitude(data, pinned), latitude(data, pinned)])!} />}
              </MapCanvas>
            </div>
          </div>
          <div className="mt-4">
            <HistogramKey layer={layer} values={values} weights={weights} range={range} pick={part} onPick={(p) => setPick(p && { layer, part: p })} />
          </div>
        </Panel>
        <div className="flex min-w-0 flex-col gap-4">
          <ProvinceSwarm provinces={provinces} values={averages} layer={layer} range={range} hovered={cell !== null ? owner[cell] : province} onHover={setProvince} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Ranking title={better ? "Best five" : "Highest five"} rows={order.slice(0, 5)} format={format} onHover={setProvince} />
            <Ranking title={better ? "Worst five" : "Lowest five"} rows={order.slice(-5).reverse()} format={format} onHover={setProvince} />
          </div>
          <CostPanel className="flex-1" />
        </div>
      </div>
      {pinned !== null && (
        <div className="mt-4">
          <CellCard grid={data} cell={pinned} name={`${provinces[owner[pinned]].name} ${provinces[owner[pinned]].thai}`} extra={extra} index={index} onClose={() => setPinned(null)} />
        </div>
      )}
      <DataTable
        summary="Show every province as a table"
        rows={provinces}
        columns={[
          { label: "Province", value: (p) => p.name, show: (p) => `${p.name} ${p.thai}` },
          { label: "Region", value: (p) => p.region },
          { label: "Capacity factor", value: (p) => p.yield, show: (p) => LAYERS.cf.format(capacityFactor(p.yield * scale)) },
          { label: financed ? "LCOE, country financing" : "LCOE", value: (p) => factor / (p.yield * scale), show: (p) => `${(factor / (p.yield * scale)).toFixed(2)}¢/kWh` },
          { label: "Best tilt", value: (p) => p.tilt, show: (p) => `${p.tilt}°` },
          { label: type === "farm" ? "Heat loss" : "Heat loss, open farm", value: (p) => p.heat, show: (p) => `${p.heat.toFixed(1)}%` },
          { label: "Seasonality", value: (p) => seasonality(p.months), show: (p) => LAYERS.season.format(seasonality(p.months)) },
        ]}
      />
    </>
  );
}

function Ranking({
  title,
  rows,
  format,
  onHover,
}: {
  title: string;
  rows: { p: Province; i: number; v: number }[];
  format: (v: number) => string;
  onHover: (province: number | null) => void;
}) {
  return (
    <Panel title={title}>
      <ol className="text-sm" {...hoverEnd(() => onHover(null))}>
        {rows.map(({ p, i, v }) => (
          <li key={i} onPointerEnter={() => onHover(i)} className="flex items-baseline justify-between gap-3 border-t border-night-700/60 py-1.5 first:border-0 hover:bg-night-800">
            <span className="min-w-0 truncate text-haze-100">
              {p.name} <span className="text-xs text-haze-400">{p.thai}</span>
            </span>
            <span className="shrink-0 font-mono text-xs text-haze-300">{format(v)}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
