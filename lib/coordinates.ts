import { geodesicArea, type LatLng } from "./roofLayout";

export type Parsed<T> = { value: T; error?: undefined } | { value?: undefined; error: string };

/** Larger than any single solar plant, so a bigger outline is a typo. */
const MAX_SITE_M2 = 200e6;

/** Reads "13.7563, 100.5018", the form Google Maps copies. */
export function parsePoint(text: string): Parsed<LatLng> {
  const clean = text.trim().replace(/^[([]|[)\]]$/g, "").replace(/[−–]/g, "-");
  const match = clean.match(/^([+-]?\d+(?:\.\d+)?)°?(?:\s*[,;]\s*|\s+)([+-]?\d+(?:\.\d+)?)°?$/);
  if (!match) return { error: "Enter latitude, then longitude, as decimal numbers. For example: 13.7563, 100.5018" };
  const [lat, lng] = [Number(match[1]), Number(match[2])];
  if (Math.abs(lat) > 90 && Math.abs(lng) <= 90) return { error: "Latitude comes first. These two numbers look swapped." };
  if (Math.abs(lat) > 90) return { error: "Latitude must be between -90 and 90." };
  if (Math.abs(lng) > 180) return { error: "Longitude must be between -180 and 180." };
  return { value: { lat, lng } };
}

/** Reads a site outline, one corner per line. */
export function parseOutline(text: string): Parsed<LatLng[]> {
  const lines = text.split("\n").map((l) => l.trim());
  const points: LatLng[] = [];
  for (const [i, line] of lines.entries()) {
    if (!line) continue;
    const p = parsePoint(line);
    if (p.error !== undefined) return { error: `Line ${i + 1}: ${p.error}` };
    points.push(p.value);
  }
  // Many tools repeat the first corner to close the shape.
  const [first, last] = [points[0], points[points.length - 1]];
  if (points.length > 3 && first.lat === last.lat && first.lng === last.lng) points.pop();
  if (points.length < 3) return { error: "Enter at least three corners, one per line." };
  const area = geodesicArea(points);
  if (area < 1) return { error: "These corners don't enclose an area. Check that they aren't all on one line." };
  if (area > MAX_SITE_M2) return { error: "This outline covers more than 200 km². Check the corners for a typing mistake." };
  return { value: points };
}
