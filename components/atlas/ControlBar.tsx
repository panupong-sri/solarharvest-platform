"use client";

import type { SiteIndex } from "@/lib/atlas/useSite";
import { useAtlasStore } from "@/lib/atlas/store";
import { Choice } from "./ui";

const CHAPTERS = [
  ["world", "World"],
  ["thailand", "Thailand"],
  ["sun-lab", "Sun lab"],
  ["arrangements", "Arrangements"],
  ["types", "Types"],
  ["sources", "Sources"],
];
const ROOF = "Trackers don't fit on a roof";

/** Choices every chart follows. Stays below the header while
 * scrolling, unless the window is too short for both. */
export function ControlBar({ index }: { index: SiteIndex | null }) {
  const { place, conditions, setPlace, setConditions } = useAtlasStore();
  const thai = index?.sites.filter((s) => s.country === "Thailand") ?? [];
  const world = index?.sites.filter((s) => s.country !== "Thailand") ?? [];
  const roof = conditions.type === "rooftop" ? ROOF : undefined;

  return (
    <div className="z-[1000] border-y border-night-700 bg-night-950/95 backdrop-blur md:[@media(min-height:600px)]:sticky md:top-[calc(4rem+env(safe-area-inset-top))]">
      <div className="mx-auto flex max-w-[1480px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <nav aria-label="Chapters" className="flex max-w-full gap-4 overflow-x-auto text-xs [scrollbar-width:none]">
          {CHAPTERS.map(([id, name]) => (
            <a key={id} href={`#${id}`} className="shrink-0 text-haze-300 underline-offset-4 pointer-coarse:py-2.5 hover:text-haze-100 hover:underline">
              {name}
            </a>
          ))}
        </nav>
        <label className="flex items-center gap-2 text-xs text-haze-400">
          Place
          <select
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            className="border border-night-600 bg-night-900 px-2 py-1.5 text-sm text-haze-100"
          >
            <optgroup label="Thailand">
              {thai.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="World">
              {world.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}, {s.country}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <Choice
          label="Solar type"
          value={conditions.type}
          onChange={(type) => setConditions({ type })}
          options={[
            { value: "farm", label: "Solar farm" },
            { value: "floating", label: "Floating" },
            { value: "rooftop", label: "Rooftop" },
          ]}
        />
        <Choice
          label="Arrangement"
          value={conditions.arrangement}
          onChange={(arrangement) => setConditions({ arrangement })}
          options={[
            { value: "fixed", label: "Fixed" },
            { value: "ew", label: "East-West" },
            { value: "single", label: "Single-axis", disabled: roof },
            { value: "dual", label: "Dual-axis", disabled: roof },
          ]}
        />
      </div>
    </div>
  );
}
