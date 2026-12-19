import { useCallback, useEffect, useState } from "react";
import type { FeatureCollection, MultiLineString } from "geojson";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { PLACE_ISO, type PlaceRuns } from "./compare";
import type { Finance, Thailand, World } from "./maps";
import { download, loadIndex, once } from "./useSite";

export type Outline = { land: FeatureCollection; borders: MultiLineString };

const json = <T,>(path: string) => once(path, async () => (await (await download(path)).json()) as T);

function outline(topology: Topology, name: string, skip?: string): Outline {
  const all = topology.objects[name] as GeometryCollection;
  const kept: GeometryCollection = { ...all, geometries: all.geometries.filter((g) => g.id !== skip) };
  return { land: feature(topology, kept) as FeatureCollection, borders: mesh(topology, kept, (a, b) => a !== b) };
}

/** Everything the world chapter needs. 010 is Antarctica. */
export const loadWorld = () =>
  once("world", async () => {
    const [data, finance, shapes] = await Promise.all([
      json<World>("world.json"),
      json<Finance>("finance.json"),
      import("world-atlas/countries-50m.json"),
    ]);
    return { data, finance, outline: outline((shapes.default ?? shapes) as unknown as Topology, "countries", "010") };
  });

export const loadThailand = () =>
  once("thailand", async () => {
    const [data, finance, shapes] = await Promise.all([
      json<Thailand>("thailand.json"),
      json<Finance>("finance.json"),
      json<Topology>("thailand-map.json"),
    ]);
    return { data, finance, outline: outline(shapes, "provinces") };
  });

/** Pre-run results for every Sun lab place, with their financing. */
export const loadCompare = () =>
  once("compare", async () => {
    const [runs, finance, index] = await Promise.all([json<PlaceRuns[]>("compare.json"), json<Finance>("finance.json"), loadIndex()]);
    return index.sites.map((site, i) => ({ site, runs: runs[i], extra: finance.extra[PLACE_ISO[site.country]] }));
  });
export type Compared = Awaited<ReturnType<typeof loadCompare>>[number];

/** Loads data once its chapter is close to the screen. */
export function useNearby<T>(load: () => Promise<T>): [(el: HTMLElement | null) => (() => void) | void, T | null, string | null] {
  const [near, setNear] = useState(false);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "800px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let live = true;
    load().then(
      (d) => live && setData(d),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [near, load]);
  return [ref, data, error];
}
