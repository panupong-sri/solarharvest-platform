import type { Setup } from "./engine";

/** Conditions behind every pre-run comparison between places. */
export const STANDARD = { cooling: 5, loss: 14, albedo: 0.2, tilt: 0, azimuth: 0 } satisfies Partial<Setup>;
/** East-West pairs are built low and dense. */
export const EW_TILT = 10;
