/** Shared mounting-related pure utils, used by both the Simple tab's
 * `SystemConfigForm` and the Layout page's `LayoutSystemConfigForm`. */

/** %/°C temperature coefficient magnitude by technology, mirroring backend
 * GAMMA_R (backend/app/services/pvlib_calc.py) — used only for client-side
 * gain/penalty hint text. */
export const GAMMA_R: Record<string, number> = { crystSi: 0.4, CIS: 0.38, CdTe: 0.3, Unknown: 0.38 };

export function parseRoofPitch(val: string): number | null {
  const ratio = val.match(/^(\d+\.?\d*)\s*:\s*(\d+\.?\d*)$/);
  let deg: number;
  if (ratio) {
    deg = Math.round((Math.atan2(parseFloat(ratio[1]), parseFloat(ratio[2])) * 180) / Math.PI);
  } else {
    deg = Math.round(parseFloat(val.replace(/[°\s]/g, "")));
  }
  if (isNaN(deg) || deg < 0 || deg > 90) return null;
  return deg;
}

export const SYSTEM_TYPES = [
  { key: "farm", label: "Solar Farm", icon: "⛰" },
  { key: "rooftop", label: "Rooftop", icon: "🏠" },
  { key: "fpv", label: "Floating (FPV)", icon: "🌊" },
] as const;

export type SystemTypeKey = (typeof SYSTEM_TYPES)[number]["key"];
