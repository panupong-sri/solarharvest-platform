import { hourAngleDeg } from "./sunPosition";

/** Illustrative (not a physically exact backtracking-tracker model —
 * consistent with `sunPosition.ts`'s own stated approximations) panel
 * tilt/azimuth for the Layout 3D preview, as a function of tracking type. */

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function resolvePanelOrientation({
  tracking,
  fixedTiltDeg,
  fixedAzimuthCompassDeg,
  axisAzimuthCompassDeg,
  hourOfDay,
  sunAltitudeDeg,
  sunAzimuthCompassDeg,
}: {
  tracking: 0 | 1 | 2;
  fixedTiltDeg: number;
  fixedAzimuthCompassDeg: number;
  /** Compass bearing of the tracking axis line (single-axis only). */
  axisAzimuthCompassDeg: number;
  hourOfDay: number;
  sunAltitudeDeg: number;
  sunAzimuthCompassDeg: number;
}): { tiltDeg: number; azimuthCompassDeg: number } {
  if (tracking === 0) {
    return { tiltDeg: fixedTiltDeg, azimuthCompassDeg: fixedAzimuthCompassDeg };
  }

  if (tracking === 1) {
    // Horizontal single-axis tracker: rotation driven directly by hour angle
    // (exact only at the equator with zero declination — a reasonable
    // illustrative stand-in elsewhere, same spirit as sunPosition.ts).
    const rot = Math.max(-60, Math.min(60, hourAngleDeg(hourOfDay)));
    return {
      tiltDeg: Math.abs(rot),
      azimuthCompassDeg: normalizeDeg(axisAzimuthCompassDeg + (rot >= 0 ? 90 : -90)),
    };
  }

  // Dual-axis: panel normal points exactly at the sun. Holds flat once the
  // sun is below the horizon (no meaningful facing direction).
  if (sunAltitudeDeg < 0) return { tiltDeg: 0, azimuthCompassDeg: sunAzimuthCompassDeg };
  return {
    tiltDeg: Math.max(0, Math.min(90, 90 - sunAltitudeDeg)),
    azimuthCompassDeg: sunAzimuthCompassDeg,
  };
}
