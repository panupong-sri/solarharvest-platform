/**
 * Hourly PV model for the Solar Atlas, fast enough to rerun while a slider
 * moves. Follows the same steps as the Advanced simulation in the API, with a
 * linear temperature coefficient in place of the full module model:
 * Hay-Davies sky light, glass reflection on direct light, SAPM cell temperature.
 * Checked against pvlib by backend/tests/test_atlas.py.
 */

export const HOURS = 8760;
const D2R = Math.PI / 180;
/** Must match SUN_YEAR in backend/scripts/build_atlas.py. */
const SUN_YEAR = 2023;
const DAYS_TO_J2000 = (Date.UTC(SUN_YEAR, 0, 1) - Date.UTC(2000, 0, 1, 12)) / 86_400_000;

export type SiteInfo = {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  climate: string;
  elevation: number;
  /** Local standard time, hours ahead of UTC. No summer time. */
  tzHours: number;
  /** Minutes past each local hour at which the weather values apply. */
  minute: number;
  /** Yearly sunlight on flat ground, kWh/m². */
  ghi: number;
  /** Yearly mean air temperature, °C. */
  temp: number;
};

export type SolarType = "farm" | "floating" | "rooftop";
export type Arrangement = "fixed" | "ew" | "single" | "dual";

export type Setup = {
  type: SolarType;
  arrangement: Arrangement;
  /** Panel angle from flat. Ignored by trackers. */
  tilt: number;
  /** Compass direction the panels face. E-W pairs face 90° either side. */
  azimuth: number;
  /** °C taken off the air temperature over water. */
  cooling: number;
  /** Dirt, wiring, inverter and other losses, %. */
  loss: number;
  /** Share of light the ground reflects, 0 to 1. */
  albedo: number;
};

/** Unit vector to the sun: east, north, up. */
export type Vec = [number, number, number];

export type Site = SiteInfo & {
  ghi8760: Float32Array;
  dni: Float32Array;
  dhi: Float32Array;
  air: Float32Array;
  wind: Float32Array;
  /** Sun direction at each hour's sample time. */
  east: Float32Array;
  north: Float32Array;
  up: Float32Array;
  /** Hours with any sunlight, the only ones worth calculating. */
  lit: Uint16Array;
  /** Beam share used by the Hay-Davies sky model. */
  aniso: Float32Array;
};

/** Sun direction, from the Astronomical Almanac's low-precision formula
 * (about 0.01°). hourOfYear is local standard time and may be fractional. */
export function sunVector(site: Pick<SiteInfo, "lat" | "lon" | "tzHours">, hourOfYear: number): Vec {
  const d = DAYS_TO_J2000 + (hourOfYear - site.tzHours) / 24;
  const g = (357.529 + 0.98560028 * d) * D2R;
  const L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
  const e = (23.439 - 3.6e-7 * d) * D2R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const sinDec = Math.sin(e) * Math.sin(L);
  const cosDec = Math.sqrt(1 - sinDec * sinDec);
  const sidereal = (280.46061837 + 360.98564736629 * d + site.lon) * D2R;
  const h = sidereal - ra;
  const sinLat = Math.sin(site.lat * D2R);
  const cosLat = Math.cos(site.lat * D2R);
  return [
    -cosDec * Math.sin(h),
    sinDec * cosLat - cosDec * Math.cos(h) * sinLat,
    sinDec * sinLat + cosDec * Math.cos(h) * cosLat,
  ];
}

export function sunAngles([e, n, u]: Vec): { altitude: number; azimuth: number } {
  return { altitude: Math.asin(Math.min(1, Math.max(-1, u))) / D2R, azimuth: (Math.atan2(e, n) / D2R + 360) % 360 };
}

/** Decodes a file written by build_atlas.py. */
export function decodeSite(info: SiteInfo, buffer: ArrayBuffer): Site {
  const raw = new Int16Array(buffer);
  if (raw.length !== HOURS * 5) throw new Error(`Weather file for ${info.name} is incomplete`);
  const column = (i: number, scale: number) => Float32Array.from(raw.subarray(i * HOURS, (i + 1) * HOURS), (v) => v / scale);
  const [ghi8760, dni, dhi, air, wind] = [column(0, 1), column(1, 1), column(2, 1), column(3, 10), column(4, 100)];
  const east = new Float32Array(HOURS);
  const north = new Float32Array(HOURS);
  const up = new Float32Array(HOURS);
  const aniso = new Float32Array(HOURS);
  const lit: number[] = [];
  for (let i = 0; i < HOURS; i++) {
    [east[i], north[i], up[i]] = sunVector(info, i + info.minute / 60);
    const extra = 1366.1 * (1 + 0.033 * Math.cos((2 * Math.PI * (i / 24)) / 365));
    aniso[i] = dni[i] / extra;
    if (ghi8760[i] > 0 || dhi[i] > 0) lit.push(i);
  }
  return { ...info, ghi8760, dni, dhi, air, wind, east, north, up, aniso, lit: Uint16Array.from(lit) };
}

/** Share of direct light passing the glass, against a head-on beam, by
 * cosine of the angle of incidence. Fresnel and absorption, as in pvlib's
 * `iam.physical` defaults. */
const IAM = (() => {
  const [n, k, thickness, steps] = [1.526, 4, 0.002, 2000];
  const pass = (cosIn: number) => {
    const sinR = Math.sqrt(1 - cosIn * cosIn) / n;
    const cosR = Math.sqrt(1 - sinR * sinR);
    const s = ((cosIn - n * cosR) / (cosIn + n * cosR)) ** 2;
    const p = ((cosR - n * cosIn) / (cosR + n * cosIn)) ** 2;
    return (1 - (s + p) / 2) * Math.exp((-k * thickness) / cosR);
  };
  const head = pass(1);
  return Float32Array.from({ length: steps + 1 }, (_, i) => pass(i / steps) / head);
})();

/** SAPM cell temperature: open rack for farm and floating, close to the
 * surface for rooftop. The same sets as the API. */
const THERMAL = {
  farm: { a: -3.47, b: -0.0594, dT: 3 },
  floating: { a: -3.47, b: -0.0594, dT: 3 },
  rooftop: { a: -2.98, b: -0.0471, dT: 1 },
};
/** Power lost per °C, as GAMMA_R['crystSi'] in the API. */
export const GAMMA = 0.004;
export const TRACKER_MAX_ANGLE = 60;
/** Panel width ÷ row spacing assumed for single-axis trackers. */
export const TRACKER_GCR = 0.4;

/** Rotation of a north-south tracker, degrees, positive towards east. Turns
 * back near sunrise and sunset so rows don't shade each other. */
export function trackerRotation(east: number, up: number): number {
  if (up <= 0) return 0;
  const ideal = Math.atan2(east, up);
  const reach = Math.abs(Math.cos(ideal)) / TRACKER_GCR;
  const back = reach < 1 ? Math.acos(reach) : 0;
  const angle = (ideal - Math.sign(ideal) * back) / D2R;
  return Math.max(-TRACKER_MAX_ANGLE, Math.min(TRACKER_MAX_ANGLE, angle));
}

/** Direction each panel surface faces at a moment: tilt from flat and compass
 * azimuth. E-W pairs have two. */
export function panelFaces(setup: Pick<Setup, "arrangement" | "tilt" | "azimuth">, sun: Vec): { tilt: number; azimuth: number }[] {
  switch (setup.arrangement) {
    case "fixed":
      return [{ tilt: setup.tilt, azimuth: setup.azimuth }];
    case "ew":
      return [-90, 90].map((d) => ({ tilt: setup.tilt, azimuth: (setup.azimuth + d + 360) % 360 }));
    case "single": {
      const r = trackerRotation(sun[0], sun[2]);
      return [{ tilt: Math.abs(r), azimuth: r >= 0 ? 90 : 270 }];
    }
    case "dual": {
      const { altitude, azimuth } = sunAngles(sun);
      return [altitude > 0 ? { tilt: 90 - altitude, azimuth } : { tilt: 0, azimuth: 180 }];
    }
  }
}

export type YearResult = {
  /** Output for each hour, kW per kWp. */
  hourly: Float32Array;
  /** kWh per kWp. */
  total: number;
  /** Sunlight on the panels, kWh/m². */
  irradiation: number;
};

/** One year of output. Pass `into` to reuse an array between runs. */
export function simulate(site: Site, setup: Setup, into?: Float32Array): YearResult {
  const hourly = into ?? new Float32Array(HOURS);
  hourly.fill(0);
  const { ghi8760, dni, dhi, air, wind, east, north, up, aniso, lit } = site;
  const { a, b, dT } = THERMAL[setup.type];
  const cooling = setup.type === "floating" ? setup.cooling : 0;
  const keep = (1 - setup.loss / 100) / 1000;
  const faces = setup.arrangement === "fixed" || setup.arrangement === "ew" ? panelFaces(setup, [0, 0, 1]) : [null];
  const share = 1 / faces.length;
  let total = 0;
  let light = 0;

  for (const face of faces) {
    let nx = 0;
    let ny = 0;
    let nz = 1;
    if (face) {
      nx = Math.sin(face.tilt * D2R) * Math.sin(face.azimuth * D2R);
      ny = Math.sin(face.tilt * D2R) * Math.cos(face.azimuth * D2R);
      nz = Math.cos(face.tilt * D2R);
    }
    for (let k = 0; k < lit.length; k++) {
      const i = lit[k];
      if (setup.arrangement === "single") {
        const r = trackerRotation(east[i], up[i]) * D2R;
        nx = Math.sin(r);
        nz = Math.cos(r);
      } else if (setup.arrangement === "dual") {
        const day = up[i] > 0;
        nx = day ? east[i] : 0;
        ny = day ? north[i] : 0;
        nz = day ? up[i] : 1;
      }
      const cos = Math.max(0, east[i] * nx + north[i] * ny + up[i] * nz);
      const direct = dni[i] * cos;
      const around = (aniso[i] * cos) / Math.max(up[i], 0.01745);
      const sky = dhi[i] * (around + ((1 - aniso[i]) * (1 + nz)) / 2);
      const ground = (ghi8760[i] * setup.albedo * (1 - nz)) / 2;
      const poa = direct + sky + ground;
      const cell = air[i] - cooling + poa * Math.exp(a + b * wind[i]) + (poa / 1000) * dT;
      const useful = direct * IAM[Math.min(2000, (cos * 2000 + 0.5) | 0)] + sky + ground;
      const kw = Math.max(0, useful * keep * (1 - GAMMA * (cell - 25))) * share;
      hourly[i] += kw;
      total += kw;
      light += poa * share;
    }
  }
  return { hourly, total, irradiation: light / 1000 };
}

/** Direction that faces the equator. */
export function equatorAzimuth(lat: number): number {
  return lat >= 0 ? 180 : 0;
}

export const MAP_TILTS = Array.from({ length: 19 }, (_, i) => i * 5);
export const MAP_AZIMUTHS = Array.from({ length: 25 }, (_, i) => i * 15);

export type AngleMap = { values: number[][]; best: { tilt: number; azimuth: number; total: number } };

/** Yearly output for every tilt (rows) and azimuth (columns), and the best
 * setting to the nearest degree of tilt and 5° of azimuth. */
export function angleMap(site: Site, setup: Setup): AngleMap {
  const scratch = new Float32Array(HOURS);
  const run = (tilt: number, azimuth: number) => simulate(site, { ...setup, tilt, azimuth }, scratch).total;
  const values = MAP_TILTS.map((tilt) => {
    if (tilt === 0) return Array<number>(MAP_AZIMUTHS.length).fill(run(0, 0));
    const row = MAP_AZIMUTHS.slice(0, -1).map((az) => run(tilt, az));
    return [...row, row[0]];
  });
  let best = { tilt: 0, azimuth: equatorAzimuth(site.lat), total: values[0][0] };
  values.forEach((row, t) =>
    row.forEach((total, a) => {
      if (total > best.total + 1e-9) best = { tilt: MAP_TILTS[t], azimuth: MAP_AZIMUTHS[a] % 360, total };
    }),
  );
  const coarse = best;
  for (let tilt = Math.max(0, coarse.tilt - 4); tilt <= Math.min(90, coarse.tilt + 4); tilt++) {
    for (let d = -10; d <= 10; d += 5) {
      const azimuth = (coarse.azimuth + d + 360) % 360;
      const total = run(tilt, azimuth);
      if (total > best.total + 1e-9) best = { tilt, azimuth, total };
    }
  }
  return { values, best };
}
