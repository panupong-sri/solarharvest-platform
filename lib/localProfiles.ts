/** Saved scenarios and custom equipment, kept in this browser only. The
 * functions are async so a server-backed store could replace them later. */
import type {
  AdvProfile,
  CustomEquipmentResponse,
  EquipmentKind,
  LPProfile,
  SaveAdvProfileParams,
  SaveLPProfileParams,
  SaveSimProfileParams,
  SimProfile,
} from "./types";

const PREFIX = "solarharvest:";

export class StorageError extends Error {}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    throw new StorageError("Could not save — browser storage is full or disabled.");
  }
}

function nextId(rows: { id: number }[]): number {
  return rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
}

const ok = { ok: true };

export async function listSimProfiles(): Promise<SimProfile[]> {
  return read<SimProfile[]>("simple", []);
}
export async function saveSimProfile(payload: SaveSimProfileParams): Promise<SimProfile> {
  const rows = await listSimProfiles();
  const row: SimProfile = { ...payload, id: nextId(rows) };
  write("simple", [...rows, row]);
  return row;
}
export async function deleteSimProfile(id: number) {
  write(
    "simple",
    (await listSimProfiles()).filter((r) => r.id !== id),
  );
  return ok;
}
export async function clearSimProfiles() {
  write("simple", []);
  return ok;
}

export async function listAdvProfiles(): Promise<AdvProfile[]> {
  return read<AdvProfile[]>("advanced", []);
}
export async function saveAdvProfile(payload: SaveAdvProfileParams): Promise<AdvProfile> {
  const rows = await listAdvProfiles();
  const row: AdvProfile = { ...payload, id: nextId(rows) };
  write("advanced", [...rows, row]);
  return row;
}
export async function deleteAdvProfile(id: number) {
  write(
    "advanced",
    (await listAdvProfiles()).filter((r) => r.id !== id),
  );
  return ok;
}
export async function clearAdvProfiles() {
  write("advanced", []);
  return ok;
}

export async function listLoadProfiles(): Promise<LPProfile[]> {
  return read<LPProfile[]>("load", []);
}
export async function saveLoadProfile(payload: SaveLPProfileParams): Promise<LPProfile> {
  write("load", [payload, ...(await listLoadProfiles())]);
  return payload;
}
export async function deleteLoadProfile(id: string) {
  write(
    "load",
    (await listLoadProfiles()).filter((r) => r.id !== id),
  );
  return ok;
}

export async function listCustomEquipment(): Promise<CustomEquipmentResponse> {
  return read<CustomEquipmentResponse>("equipment", { modules: {}, inverters: {} });
}
export async function saveCustomEquipment(payload: {
  kind: EquipmentKind;
  name: string;
  params: Record<string, unknown>;
}) {
  const all = await listCustomEquipment();
  const key = payload.kind === "module" ? "modules" : "inverters";
  write("equipment", { ...all, [key]: { ...all[key], [payload.name]: payload.params } });
  return ok;
}
export async function deleteCustomEquipmentByName(kind: EquipmentKind, name: string) {
  const all = await listCustomEquipment();
  const key = kind === "module" ? "modules" : "inverters";
  const rest = Object.fromEntries(Object.entries(all[key]).filter(([n]) => n !== name));
  write("equipment", { ...all, [key]: rest });
  return ok;
}
