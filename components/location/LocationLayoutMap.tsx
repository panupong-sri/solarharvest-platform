"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import L from "leaflet";
import { loadTiles, MAP_CREDIT, MAPTILER_LOGO } from "@/lib/satellite";
import type { Location } from "@/lib/store";
import type { LatLng } from "@/lib/roofLayout";

const markerIcon = L.icon({
  iconUrl: "/leaflet/marker-icon.png",
  iconRetinaUrl: "/leaflet/marker-icon-2x.png",
  shadowUrl: "/leaflet/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const round = (v: number, digits: number) => Number(v.toFixed(digits));

const Logo = L.Control.extend({
  onAdd() {
    const link = L.DomUtil.create("a");
    link.href = "https://www.maptiler.com";
    link.target = "_blank";
    link.rel = "noopener";
    const img = L.DomUtil.create("img", "", link);
    img.src = MAPTILER_LOGO;
    img.alt = "MapTiler";
    img.height = 22;
    return link;
  },
});

/** Satellite map for placing the pin or tracing the site outline. */
export function LocationLayoutMap({
  location,
  onLocationChange,
  drawMode,
  points,
  onAddPoint,
  onFail,
}: {
  location: Location | null;
  onLocationChange: (loc: Location) => void;
  drawMode: boolean;
  points: LatLng[];
  onAddPoint: (pt: LatLng) => void;
  /** Called when the imagery can't be loaded. */
  onFail: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const shapes = useRef<L.LayerGroup | null>(null);

  const place = useEffectEvent(({ lat, lng }: L.LatLng) => onLocationChange({ lat: round(lat, 5), lon: round(lng, 5) }));
  const click = useEffectEvent((at: L.LatLng) => {
    if (drawMode) onAddPoint({ lat: round(at.lat, 6), lng: round(at.lng, 6) });
    else place(at);
  });
  const fail = useEffectEvent(onFail);
  const start = useEffectEvent((): [L.LatLngExpression, number] => [
    location ? [location.lat, location.lon] : [13.7563, 100.5018],
    points.length >= 3 ? 17 : location ? 15 : 5,
  ]);

  useEffect(() => {
    const stop = new AbortController();
    const m = L.map(box.current!).setView(...start());
    map.current = m;
    shapes.current = L.layerGroup().addTo(m);
    new Logo({ position: "bottomleft" }).addTo(m);
    m.on("click", (e) => click(e.latlng));
    loadTiles(stop.signal)
      .then(({ url, maxZoom, tileSize }) => {
        let loaded = false;
        let errors = 0;
        L.tileLayer(url, { tileSize, zoomOffset: tileSize === 512 ? -1 : 0, minZoom: 1, maxNativeZoom: maxZoom, maxZoom: 21, attribution: MAP_CREDIT })
          .on("tileload", () => (loaded = true))
          // Over the monthly limit every tile fails; one missing tile is normal.
          .on("tileerror", () => {
            errors += 1;
            if (!loaded && errors >= 3) fail();
          })
          .addTo(m);
      })
      .catch(() => !stop.signal.aborted && fail());
    return () => {
      stop.abort();
      m.remove();
      map.current = null;
    };
  }, []);

  const lat = location?.lat;
  const lon = location?.lon;
  useEffect(() => {
    const m = map.current;
    const group = shapes.current;
    if (!m || !group) return;
    group.clearLayers();
    if (!drawMode) {
      if (lat === undefined || lon === undefined) return;
      const pin = L.marker([lat, lon], { icon: markerIcon, draggable: true, alt: "Site location" }).addTo(group);
      pin.on("dragend", () => place(pin.getLatLng()));
      return;
    }
    const corners = points.map((p) => L.latLng(p.lat, p.lng));
    if (corners.length === 2) L.polyline(corners, { color: "#E28A1E", weight: 2, interactive: false }).addTo(group);
    if (corners.length >= 3) L.polygon(corners, { color: "#E28A1E", weight: 2, fillOpacity: 0.15, interactive: false }).addTo(group);
    for (const c of corners) L.circleMarker(c, { radius: 4, color: "#1E5690", fillOpacity: 1, interactive: false }).addTo(group);
    // Typed corners can be anywhere; clicked ones are already in view.
    if (corners.length && !m.getBounds().contains(L.latLngBounds(corners))) m.fitBounds(L.latLngBounds(corners), { maxZoom: 19, padding: [30, 30] });
  }, [lat, lon, drawMode, points]);

  useEffect(() => {
    const m = map.current;
    if (m && !drawMode && lat !== undefined && lon !== undefined) m.setView([lat, lon], m.getZoom() < 6 ? 15 : m.getZoom());
  }, [lat, lon, drawMode]);

  return <div ref={box} className="h-full w-full" />;
}
