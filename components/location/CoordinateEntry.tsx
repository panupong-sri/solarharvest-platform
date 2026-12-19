"use client";

import { useState } from "react";
import { parseOutline, parsePoint } from "@/lib/coordinates";
import type { LatLng } from "@/lib/roofLayout";

const field = "w-full border border-paper-200 bg-paper-0 px-3 py-2 font-mono text-sm text-ink-900 focus-visible:outline-2 focus-visible:outline-blueprint-600";

/** Sets the site by typing, for anyone who looked it up elsewhere. */
export function CoordinateEntry({ polygon, label, onPoint, onOutline }: { polygon: boolean; label: string; onPoint: (p: LatLng) => void; onOutline: (pts: LatLng[]) => void }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function apply(e: React.FormEvent) {
    e.preventDefault();
    const { value, error } = polygon ? parseOutline(text) : parsePoint(text);
    if (value === undefined) return setMessage({ ok: false, text: error });
    if (Array.isArray(value)) onOutline(value);
    else onPoint(value);
    setMessage({ ok: true, text: polygon ? "Outline set." : "Location set." });
  }

  const props = {
    id: "coordinates",
    value: text,
    "aria-invalid": message?.ok === false,
    "aria-describedby": "coordinates-help coordinates-message",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setText(e.target.value);
      setMessage(null);
    },
  };

  return (
    <form onSubmit={apply} className="border border-paper-200 bg-paper-50 p-3">
      <label htmlFor="coordinates" className="text-xs font-medium text-ink-900">
        {label}
      </label>
      <div className="mt-1.5 flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-56">
          {polygon ? (
            <textarea {...props} rows={4} className={field} placeholder={"13.75600, 100.50100\n13.75600, 100.50200\n13.75700, 100.50200"} />
          ) : (
            <input {...props} type="text" autoComplete="off" className={field} placeholder="13.7563, 100.5018" />
          )}
        </div>
        <button type="submit" className="border border-solar-500 bg-solar-50 px-4 py-2 text-sm text-solar-700 hover:bg-solar-100">
          {polygon ? "Set outline" : "Set location"}
        </button>
      </div>
      <p id="coordinates-help" className="mt-1.5 text-xs text-ink-600">
        {polygon
          ? "One corner per line, latitude first, in order around the edge. Use a survey, GPS readings or site drawings."
          : "Latitude first. In Google Maps, right-click the place and click the coordinates at the top to copy them."}
      </p>
      <p id="coordinates-message" aria-live="polite" className={message?.ok ? "mt-1 text-xs text-ink-900" : "mt-1 text-xs text-negative"}>
        {message?.text}
      </p>
    </form>
  );
}
