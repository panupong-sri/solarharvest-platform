/** Pure solar-altitude -> lighting mappings for the Layout 3D preview. No
 * `three` import here on purpose -- these are plain, unit-testable functions;
 * `components/threed/SunLight.tsx` and `Scene.tsx` are the only
 * places that feed their output into three.js objects. Deliberately avoids
 * drei's `<Environment>` (external HDRI fetch) -- lighting here is procedural
 * (color-stop interpolation), no network calls.
 */

type ColorStop = { alt: number; color: [number, number, number] };

const SKY_STOPS: ColorStop[] = [
  { alt: -90, color: [4, 6, 20] },
  { alt: -6, color: [10, 14, 40] },
  { alt: -2, color: [64, 38, 74] },
  { alt: 0, color: [255, 140, 66] },
  { alt: 8, color: [255, 200, 140] },
  { alt: 25, color: [140, 190, 235] },
  { alt: 60, color: [95, 165, 230] },
  { alt: 90, color: [70, 140, 220] },
];

const SUN_COLOR_STOPS: ColorStop[] = [
  { alt: -2, color: [255, 110, 40] },
  { alt: 0, color: [255, 140, 60] },
  { alt: 8, color: [255, 200, 140] },
  { alt: 25, color: [255, 244, 220] },
  { alt: 90, color: [255, 255, 255] },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function interpolateStops(stops: ColorStop[], altDeg: number): [number, number, number] {
  if (altDeg <= stops[0].alt) return stops[0].color;
  const last = stops[stops.length - 1];
  if (altDeg >= last.alt) return last.color;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (altDeg >= a.alt && altDeg <= b.alt) {
      const t = (altDeg - a.alt) / (b.alt - a.alt);
      return [lerp(a.color[0], b.color[0], t), lerp(a.color[1], b.color[1], t), lerp(a.color[2], b.color[2], t)];
    }
  }
  return last.color;
}

function toHex(rgb: [number, number, number]): string {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
}

export function skyColorFromAltitude(altDeg: number): string {
  return toHex(interpolateStops(SKY_STOPS, altDeg));
}

export function sunColorFromAltitude(altDeg: number): string {
  return toHex(interpolateStops(SUN_COLOR_STOPS, altDeg));
}

/** Directional-light intensity, 0 below the horizon ramping to a punchy
 * midday peak (>1 is intentional -- three.js directional light intensity
 * isn't capped at 1 the way a CSS/photo exposure value would be). */
export function sunIntensityFromAltitude(altDeg: number): number {
  if (altDeg <= -2) return 0;
  if (altDeg >= 30) return 1.4;
  const t = Math.min(1, (altDeg + 2) / 32);
  return 1.4 * Math.pow(t, 0.7);
}

export function ambientIntensityFromAltitude(altDeg: number): number {
  if (altDeg <= -6) return 0.08;
  if (altDeg >= 20) return 0.55;
  const t = Math.min(1, Math.max(0, (altDeg + 6) / 26));
  return 0.08 + (0.55 - 0.08) * t;
}

export function fogColorFromAltitude(altDeg: number): string {
  return skyColorFromAltitude(altDeg);
}

/** Unit vector (three.js Y-up: x=east, y=up, z=south) toward the sun, for
 * positioning the directional light. Compass azimuth: 0=N, clockwise. */
export function sunDirectionVector(altitudeDeg: number, azimuthCompassDeg: number): [number, number, number] {
  const alt = (altitudeDeg * Math.PI) / 180;
  const az = (azimuthCompassDeg * Math.PI) / 180;
  const horiz = Math.cos(alt);
  return [horiz * Math.sin(az), Math.sin(alt), -horiz * Math.cos(az)];
}

/** Sun altitude at which the shadow light hands over from sun to moon. The
 * sun's intensity is already zero here. */
const MOONRISE_SUN_ALT = -2;
const FULL_NIGHT_SUN_ALT = -10;
/** Keeps the moon high enough for short, readable shadows. */
const MOON_MIN_ALT = 25;

export function isMoonlit(sunAltDeg: number): boolean {
  return sunAltDeg <= MOONRISE_SUN_ALT;
}

/** 0 by day, rising smoothly to 1 at full night. */
export function nightFactor(sunAltDeg: number): number {
  const t = Math.min(1, Math.max(0, (MOONRISE_SUN_ALT - sunAltDeg) / (MOONRISE_SUN_ALT - FULL_NIGHT_SUN_ALT)));
  return t * t * (3 - 2 * t);
}

/** Extra soft light so the scene stays readable from sunset to sunrise:
 * none once the sun is well up, full from the horizon down. */
export function twilightFill(sunAltDeg: number): number {
  const t = Math.min(1, Math.max(0, (12 - sunAltDeg) / 12));
  return t * t * (3 - 2 * t);
}

/** A full moon stands opposite the sun. Illustrative: the height is held above
 * a minimum, and the real moon phase is ignored. */
export function moonPosition(sunAltDeg: number, sunAzimuthCompassDeg: number) {
  return {
    altitudeDeg: Math.max(MOON_MIN_ALT, -sunAltDeg),
    azimuthCompassDeg: (sunAzimuthCompassDeg + 180) % 360,
  };
}
