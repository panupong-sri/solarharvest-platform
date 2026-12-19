"use client";

/** Ported from pv-calculator.html's compassDir/compassFull/rotateArrow/updateCompassHint (~5566-5597). */

type Dir = "S" | "N" | "E" | "W" | "SE" | "SW" | "NE" | "NW";

function compassDir(v: number): Dir {
  if (v === 0) return "S";
  if (v === -180 || v === 180) return "N";
  if (v === -90) return "E";
  if (v === 90) return "W";
  if (v > -90 && v < 0) return "SE";
  if (v > 0 && v < 90) return "SW";
  if (v > -180 && v < -90) return "NE";
  return "NW";
}

const FULL_NAMES: Record<Dir, string> = {
  S: "South",
  N: "North",
  E: "East",
  W: "West",
  SE: "South-East",
  SW: "South-West",
  NE: "North-East",
  NW: "North-West",
};

export function compassFull(v: number): string {
  return FULL_NAMES[compassDir(v)];
}

const AXIS_HINTS: Record<string, string> = {
  South: "Optimal for Northern Hemisphere.",
  North: "Optimal for Southern Hemisphere.",
  East: "Maximises morning generation.",
  West: "Maximises afternoon generation.",
};

export function Compass({
  azimuth,
  tracking,
  prefix,
}: {
  azimuth: number;
  /** 0 = fixed, 1 = single-axis tracking, 2 = dual-axis tracking */
  tracking: 0 | 1 | 2;
  prefix: string;
}) {
  const dir = compassFull(azimuth);
  const rad = ((azimuth + 180 - 90) * Math.PI) / 180;
  const x2 = (44 + 32 * Math.cos(rad)).toFixed(1);
  const y2 = (44 + 32 * Math.sin(rad)).toFixed(1);

  const hint =
    tracking === 1
      ? dir === "South" || dir === "North"
        ? "N–S axis — optimal E–W tracking."
        : "E–W or tilted axis — less optimal."
      : (AXIS_HINTS[dir] ?? "");

  return (
    <div className="flex items-center gap-4 border border-paper-200 p-3">
      <svg viewBox="0 0 88 88" className="h-16 w-16 shrink-0" fill="none">
        <circle cx="44" cy="44" r="40" stroke="currentColor" strokeWidth="1.5" className="text-paper-300" />
        <text x="44" y="14" textAnchor="middle" fontSize="9" className="max-sm:text-[12px] fill-ink-600">
          N
        </text>
        <text x="44" y="80" textAnchor="middle" fontSize="9" className="max-sm:text-[12px] fill-solar-600">
          S
        </text>
        <text x="78" y="47" textAnchor="middle" fontSize="9" className="max-sm:text-[12px] fill-ink-600">
          E
        </text>
        <text x="10" y="47" textAnchor="middle" fontSize="9" className="max-sm:text-[12px] fill-ink-600">
          W
        </text>
        <line x1="44" y1="44" x2={x2} y2={y2} stroke="#E28A1E" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="44" cy="44" r="3" fill="#E28A1E" />
      </svg>
      <div className="text-xs text-ink-600">
        <p>
          {prefix} <strong className="text-ink-900">{dir}</strong>
        </p>
        <p className="mt-0.5 text-ink-500">{hint}</p>
      </div>
    </div>
  );
}
