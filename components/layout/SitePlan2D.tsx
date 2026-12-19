"use client";

import { useId, useMemo } from "react";
import { planShapes, type SitePlan, type XY } from "@/lib/sitePlan";

const W = 720;
const MAX_H = 420;
const PAD = 34;
/** Above this many modules, rows are drawn as solid strips. */
const MODULE_DETAIL_LIMIT = 2500;

const NICE = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

export function SitePlan2D({ plan, setbackM }: { plan: SitePlan; setbackM: number }) {
  const clipId = useId();

  const drawing = useMemo(() => {
    const xs = plan.outline.map((p) => p.x);
    const ys = plan.outline.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxY = Math.max(...ys);
    const spanX = Math.max(Math.max(...xs) - minX, 0.1);
    const spanY = Math.max(maxY - Math.min(...ys), 0.1);
    const scale = Math.min((W - 2 * PAD) / spanX, (MAX_H - 2 * PAD) / spanY);
    const height = Math.max(200, spanY * scale + 2 * PAD);
    const ox = (W - spanX * scale) / 2;
    const oy = (height - spanY * scale) / 2;
    const pt = (p: XY) => `${(ox + (p.x - minX) * scale).toFixed(1)},${(oy + (maxY - p.y) * scale).toFixed(1)}`;
    const path = (shapes: XY[][]) => shapes.map((s) => `M${s.map(pt).join("L")}Z`).join("");

    const detail = plan.fitModules <= MODULE_DETAIL_LIMIT ? "modules" : "strips";
    const shapes = planShapes(plan, detail);
    const barM = NICE.filter((n) => n * scale <= 130).pop() ?? 1;
    return {
      height,
      scale,
      detail,
      barM,
      outline: path([plan.outline]),
      primary: path(shapes.primary),
      secondary: path(shapes.secondary),
    };
  }, [plan]);

  const { height, scale, detail, barM } = drawing;
  const ew = plan.table.mode === "ew";

  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="block h-auto w-full border border-paper-200 bg-paper-50"
        role="img"
        aria-label={`Plan view of ${plan.fitModules} modules in ${plan.rowCount} rows`}
      >
        <clipPath id={clipId}>
          <path d={drawing.outline} />
        </clipPath>
        <path d={drawing.outline} fill="#ffffff" />
        {/* A stroke twice the setback wide, clipped to the site, is exactly the setback zone. */}
        {setbackM > 0 && (
          <path
            d={drawing.outline}
            fill="none"
            stroke="#ffeac7"
            strokeWidth={2 * setbackM * scale}
            clipPath={`url(#${clipId})`}
          />
        )}
        <path d={drawing.primary} fill="#1e5690" stroke="#b8d4ef" strokeWidth={detail === "modules" ? 0.4 : 0} />
        {ew && detail === "modules" && <path d={drawing.secondary} fill="#5495d2" stroke="#dceaf7" strokeWidth={0.4} />}
        <path d={drawing.outline} fill="none" stroke="#e28a1e" strokeWidth={2} strokeLinejoin="round" />

        <g transform={`translate(${W - 22},14)`} aria-hidden>
          <path d="M0,0 L6,16 L0,12 L-6,16 Z" fill="#17202b" />
          <text y={28} textAnchor="middle" fontSize={11} className="max-sm:translate-y-2 max-sm:text-[20px]" fontWeight={600} fill="#17202b">
            N
          </text>
        </g>
        <g transform={`translate(14,${height - 12})`} aria-hidden>
          <path d={`M0,-5 V0 H${barM * scale} V-5`} fill="none" stroke="#17202b" strokeWidth={1.2} />
          <text x={barM * scale + 6} y={1} fontSize={11} className="max-sm:text-[20px]" fill="#17202b">
            {barM} m
          </text>
        </g>
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-600">
        {ew && detail === "modules" ? (
          <>
            <Key color="#1e5690">West-facing module</Key>
            <Key color="#5495d2">East-facing module</Key>
          </>
        ) : (
          <Key color="#1e5690">{detail === "modules" ? "Module" : "Row of modules"}</Key>
        )}
        {setbackM > 0 && <Key color="#ffeac7">Edge setback</Key>}
      </figcaption>
    </figure>
  );
}

function Key({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 border border-paper-200" style={{ background: color }} />
      {children}
    </span>
  );
}
