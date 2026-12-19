import type {
  CalculateParams,
  CalculateResponse,
  ApiError,
  EquipmentKind,
  EquipmentSearchResponse,
  ModuleSpecs,
  InverterSpecs,
  SimulateParams,
  SimulateResponse,
  OptimizeParams,
  OptimizeResponse,
  FitModuleParams,
  FitInverterParams,
  FitResponse,
  RecommendParams,
  RecommendResponse,
} from "./types";

/** On Vercel the API shares the site's address, under /api (see vercel.json). */
const DEFAULT_API = process.env.NODE_ENV === "production" ? "/api" : "http://localhost:8081";
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API).replace(/\/$/, "");

class ApiClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiClientError";
  }
}

export const API_UNREACHABLE =
  "Can't reach the calculation server. Check your connection, wait a moment and try again.";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new ApiClientError(API_UNREACHABLE);
  }
  // A proxy error page (e.g. after a timeout) is HTML, not JSON.
  const body = (await res.json().catch(() => null)) as T | ApiError | null;
  if (body === null) throw new ApiClientError(API_UNREACHABLE);
  if (!res.ok || (body as ApiError).error) {
    throw new ApiClientError((body as ApiError).error ?? `Request to ${path} failed`);
  }
  return body as T;
}

function get<T>(path: string, params: Record<string, string | number | boolean>): Promise<T> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) search.set(key, String(value));
  return request<T>(`${path}?${search.toString()}`);
}

function post<T>(path: string, payload: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Loads the API, which takes a few seconds after a quiet spell, while the visitor is still choosing inputs. */
export function warmUpApi() {
  fetch(`${API_BASE_URL}/`).catch(() => undefined);
}

export function getCalculate(params: CalculateParams): Promise<CalculateResponse> {
  return get<CalculateResponse>("/calculate", {
    lat: params.lat,
    lon: params.lon,
    peakpower: params.peakpower,
    loss: params.loss,
    pvtech: params.pvtech,
    tracking: params.tracking,
    azimuth: params.azimuth,
    tilt: params.tilt,
    years: params.years,
    fpv: params.fpv ? 1 : 0,
    fpv_dt: params.fpv_dt,
    rooftop: params.rooftop ? 1 : 0,
    rooftop_dt: params.rooftop_dt,
    usehorizon: params.usehorizon ? 1 : 0,
    ...params.rows,
  });
}

export function searchEquipment(
  kind: EquipmentKind,
  query: string,
  filters: Record<string, number | undefined> = {},
): Promise<EquipmentSearchResponse> {
  const params: Record<string, string | number> = { type: kind, q: query };
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) params[key] = value;
  }
  return get<EquipmentSearchResponse>("/equipment/search", params);
}

export function getEquipmentSpecs(kind: "module", name: string): Promise<ModuleSpecs>;
export function getEquipmentSpecs(kind: "inverter", name: string): Promise<InverterSpecs>;
export function getEquipmentSpecs(kind: EquipmentKind, name: string) {
  return get<ModuleSpecs | InverterSpecs>("/equipment/specs", { type: kind, name });
}

export function getRecommendations(params: RecommendParams): Promise<RecommendResponse> {
  return post<RecommendResponse>("/equipment/recommend", params);
}

export function getSimulate(params: SimulateParams): Promise<SimulateResponse> {
  return get<SimulateResponse>("/simulate", {
    lat: params.lat,
    lon: params.lon,
    tilt: params.tilt,
    azimuth: params.azimuth,
    tracking: params.tracking,
    module: params.module,
    inverter: params.inverter,
    ...(params.moduleJson ? { module_json: JSON.stringify(params.moduleJson) } : {}),
    ...(params.inverterJson ? { inverter_json: JSON.stringify(params.inverterJson) } : {}),
    modules_per_string: params.modules_per_string,
    strings: params.strings,
    n_inverters: params.n_inverters,
    fpv: params.fpv ? 1 : 0,
    fpv_dt: params.fpv_dt,
    rooftop: params.rooftop ? 1 : 0,
    usehorizon: params.usehorizon ? 1 : 0,
    ...params.rows,
  });
}

export function fitModule(params: FitModuleParams): Promise<FitResponse> {
  return post<FitResponse>("/equipment/fit", params);
}

export function fitInverter(params: FitInverterParams): Promise<FitResponse> {
  return post<FitResponse>("/equipment/fit", params);
}

export function getOptimize(params: OptimizeParams): Promise<OptimizeResponse> {
  return get<OptimizeResponse>("/optimize", {
    lat: params.lat,
    lon: params.lon,
    peakpower: params.peakpower,
    loss: params.loss,
    pvtech: params.pvtech,
  });
}

export { ApiClientError };
