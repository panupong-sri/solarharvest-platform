/** Polygon geometry for the layout estimation. */

export type LatLng = { lat: number; lng: number };

/** Spherical-excess geodesic area of a polygon on the Earth's surface, in m².
 * Ported verbatim from Leaflet.draw's L.GeometryUtil.geodesicArea. */
export function geodesicArea(points: LatLng[]): number {
  const pointsCount = points.length;
  let area = 0;
  const d2r = Math.PI / 180;

  if (pointsCount > 2) {
    for (let i = 0; i < pointsCount; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % pointsCount];
      area += (p2.lng - p1.lng) * d2r * (2 + Math.sin(p1.lat * d2r) + Math.sin(p2.lat * d2r));
    }
    area = (area * 6378137.0 * 6378137.0) / 2.0;
  }

  return Math.abs(area);
}

/** Centroid of a polygon's vertices — used to re-center the location pin on
 * a drawn site outline, matching the old app's _refreshSimPoly (~5426-5446). */
export function centroid(points: LatLng[]): LatLng {
  const n = points.length;
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / n,
    lng: points.reduce((s, p) => s + p.lng, 0) / n,
  };
}

export type LayoutOrientation = "portrait" | "landscape";
export type LayoutMode = "standard" | "ew";
