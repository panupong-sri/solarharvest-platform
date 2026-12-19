/**
 * Client-side solar altitude/azimuth for the Layout 3D preview. SolarHarvest
 * has no backend solar-position endpoint, so this is a self-contained approximation:
 * Cooper's equation for declination, `hourOfDay` treated directly as local
 * solar time (no longitude/timezone/equation-of-time correction — this feeds
 * an illustrative sample-area preview, not an energy calculation). Azimuth
 * convention matches `sunLighting.ts`'s `sunDirectionVector`: compass
 * degrees, 0 = north, clockwise.
 */

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function dayOfYear(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const now = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.floor((now - start) / 86_400_000) + 1;
}

/** Cooper's equation: solar declination in degrees for a given day of year. */
function solarDeclinationDeg(date: Date): number {
  const n = dayOfYear(date);
  return 23.45 * Math.sin(((2 * Math.PI) / 365) * (284 + n));
}

/** `hourOfDay` (local solar time, 12 = solar noon) converted to hour angle in
 * degrees — shared with `tracking.ts`'s single-axis rotation formula. */
export function hourAngleDeg(hourOfDay: number): number {
  return 15 * (hourOfDay - 12);
}

export function computeSunPosition(
  latDeg: number,
  hourOfDay: number,
  date: Date = new Date()
): { altitudeDeg: number; azimuthCompassDeg: number } {
  const decDeg = solarDeclinationDeg(date);

  const lat = latDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const hourAngle = hourAngleDeg(hourOfDay) * DEG2RAD;

  const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hourAngle);
  const alt = Math.asin(Math.min(1, Math.max(-1, sinAlt)));

  // Azimuth measured from south (positive west), converted to compass (from north, clockwise).
  const y = Math.cos(dec) * Math.sin(hourAngle) * Math.cos(lat);
  const x = Math.sin(alt) * Math.sin(lat) - Math.sin(dec);
  const azFromSouth = Math.atan2(y, x);
  const azimuthCompassDeg = ((azFromSouth * RAD2DEG + 180) % 360 + 360) % 360;

  return { altitudeDeg: alt * RAD2DEG, azimuthCompassDeg };
}
