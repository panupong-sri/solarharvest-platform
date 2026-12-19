import { useEffect, useState } from "react";
import { decodeSite, type Site, type SiteInfo } from "./engine";

export type SiteIndex = { built: string; source: string; sites: SiteInfo[] };

const cache = new Map<string, Promise<unknown>>();

export function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let hit = cache.get(key) as Promise<T> | undefined;
  if (!hit) {
    hit = load();
    cache.set(key, hit);
    // Allow another try after a failed download.
    hit.catch(() => cache.delete(key));
  }
  return hit;
}

export async function download(path: string): Promise<Response> {
  const res = await fetch(`/atlas/${path}`);
  if (!res.ok) throw new Error(`Could not load ${path}`);
  return res;
}

export const loadIndex = () => once("index", async () => (await (await download("sites.json")).json()) as SiteIndex);

export const loadSite = (id: string) =>
  once(id, async () => {
    const info = (await loadIndex()).sites.find((s) => s.id === id);
    if (!info) throw new Error(`Unknown place ${id}`);
    return decodeSite(info, await (await download(`sites/${id}.bin`)).arrayBuffer());
  });

/** The chosen place's weather. Keeps the previous place until the next one
 * is ready, so the page never blanks. */
export function useSite(id: string): { site: Site | null; index: SiteIndex | null; error: string | null } {
  const [state, setState] = useState<{ site: Site; index: SiteIndex } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([loadSite(id), loadIndex()])
      .then(([site, index]) => {
        if (!live) return;
        setState({ site, index });
        setError(null);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [id]);
  return { site: state?.site ?? null, index: state?.index ?? null, error };
}
