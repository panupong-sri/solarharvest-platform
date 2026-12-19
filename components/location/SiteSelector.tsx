"use client";

import { useState } from "react";
import { MapPin, Pentagon, Eraser, Undo2 } from "lucide-react";
import { LocationLayoutMap } from "@/components/location";
import { CoordinateEntry } from "@/components/location/CoordinateEntry";
import { HAS_SATELLITE } from "@/lib/satellite";
import { AnnotationLabel } from "@/components/ui/blueprint";
import { cn } from "@/lib/utils";
import { useSolarHarvestStore, type SiteMode } from "@/lib/store";
import { centroid, geodesicArea, type LatLng } from "@/lib/roofLayout";
import { InfoTip } from "@/components/ui/info-tip";

const MODES: { key: SiteMode; label: string; icon: typeof MapPin }[] = [
  { key: "point", label: "Single point", icon: MapPin },
  { key: "polygon", label: "Polygon", icon: Pentagon },
];

/** Guidance shown above the map. */
export const SITE_HINT = (
  <>
    Choose <strong className="text-ink-900">Single point</strong> if you know your system size (kWp) and want the yield
    and the area it needs, or <strong className="text-ink-900">Polygon</strong> to trace your roof or site and see how
    much capacity fits.
  </>
);

/** Map block shared by the Simple Cal and Advanced Cal tabs. */
export function SiteSelector() {
  const { location, setLocation, siteMode, setSiteMode, layoutConfig, setLayoutConfig } = useSolarHarvestStore();
  const [failed, setFailed] = useState(false);
  const map = HAS_SATELLITE && !failed;
  const { points } = layoutConfig;
  const polygon = siteMode === "polygon";
  const areaM2 = polygon && points.length >= 3 ? geodesicArea(points) : 0;

  function locateAtCentroid(pts: LatLng[]) {
    if (pts.length < 3) return;
    const c = centroid(pts);
    setLocation({ lat: Number(c.lat.toFixed(5)), lon: Number(c.lng.toFixed(5)) });
  }

  function setPoints(pts: LatLng[]) {
    setLayoutConfig({ points: pts });
    locateAtCentroid(pts);
  }

  function changeMode(mode: SiteMode) {
    setSiteMode(mode);
    if (mode === "polygon") locateAtCentroid(points);
  }

  const missing = 3 - points.length;
  let hint = map ? "Click the map to place the pin, or drag it to adjust." : "";
  if (polygon) {
    if (missing > 0) {
      hint = map ? `Click the corners of your roof or site — ${missing} more point${missing > 1 ? "s" : ""} needed.` : "";
    } else {
      hint = `Site area ${Math.round(areaM2).toLocaleString("en-US")} m² (${(areaM2 / 10000).toFixed(3)} ha). Yield is calculated at the centre of the site.`;
    }
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Site selection mode" className="flex gap-1.5">
          {MODES.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={siteMode === key}
              onClick={() => changeMode(key)}
              className={cn(
                "flex items-center gap-1.5 border px-3 py-1.5 text-xs",
                siteMode === key ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
              )}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
          <InfoTip id="siteMode" className="ml-1 self-center" />
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tracking-wide uppercase">
          {polygon && points.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setPoints(points.slice(0, -1))}
                className="flex items-center gap-1 text-ink-600 hover:text-blueprint-600"
              >
                <Undo2 className="h-3 w-3" /> Undo
              </button>
              <button
                type="button"
                onClick={() => setPoints([])}
                className="flex items-center gap-1 text-ink-600 hover:text-negative"
              >
                <Eraser className="h-3 w-3" /> Clear
              </button>
            </>
          )}
          <AnnotationLabel>
            {location ? `LAT ${location.lat.toFixed(4)} / LON ${location.lon.toFixed(4)}` : "No location yet"}
          </AnnotationLabel>
        </div>
      </div>
      {map ? (
        <div className="isolate h-80 border border-paper-200">
          <LocationLayoutMap
            location={location}
            onLocationChange={setLocation}
            drawMode={polygon}
            points={points}
            onAddPoint={(pt) => setPoints([...points, pt])}
            onFail={() => setFailed(true)}
          />
        </div>
      ) : (
        <p role="status" className="border border-paper-200 bg-paper-50 px-4 py-6 text-sm text-ink-600">
          {failed
            ? "The satellite map isn't available right now. It may have reached its monthly limit. You can still enter coordinates below."
            : "The satellite map isn't set up on this site. Enter coordinates below instead."}
        </p>
      )}
      {hint && <p className="mt-1.5 text-xs text-ink-600">{hint}</p>}
      <div className="mt-3">
        <CoordinateEntry
          key={siteMode}
          polygon={polygon}
          label={`${map ? "Or enter" : "Enter"} the ${polygon ? "corners" : "coordinates"}`}
          onPoint={(p) => setLocation({ lat: Number(p.lat.toFixed(5)), lon: Number(p.lng.toFixed(5)) })}
          onOutline={setPoints}
        />
      </div>
    </div>
  );
}
