/** Simple clear-sky irradiance, used where a typical bright day is enough and
 * no weather data is loaded: Meinel direct normal plus a diffuse term, kW/m². */

const D2R = Math.PI / 180;

export function clearSkyIrradiance(altDeg: number): { dni: number; dhi: number } {
  if (altDeg <= 0) return { dni: 0, dhi: 0 };
  const sinAlt = Math.sin(altDeg * D2R);
  return {
    dni: 1.353 * Math.pow(0.7, Math.pow(1 / sinAlt, 0.678)),
    dhi: 0.1 * Math.sqrt(sinAlt),
  };
}

/** Plane-of-array irradiance (kW/m² ≈ kW per kWp) for a given tilt and compass azimuth. */
export function clearSkyPoa(altDeg: number, azDeg: number, tiltDeg: number, panelAzDeg: number): number {
  if (altDeg <= 0) return 0;
  const { dni, dhi } = clearSkyIrradiance(altDeg);
  const alt = altDeg * D2R;
  const b = tiltDeg * D2R;
  const cosInc =
    Math.cos(alt) * Math.cos((azDeg - panelAzDeg) * D2R) * Math.sin(b) + Math.sin(alt) * Math.cos(b);
  return dni * Math.max(0, cosInc) + (dhi * (1 + Math.cos(b))) / 2;
}
