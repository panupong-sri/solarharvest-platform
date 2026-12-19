"use client";

import { useMemo, useState } from "react";
import { clearSkyPoa as poa } from "@/lib/clearSky";
import { shadeFreePitch } from "@/lib/rowShading";
import { computeSunPosition } from "@/lib/sunPosition";
import { ArrowDefs, C, Figure, Legend, Plot, Range, Segmented, Stat, fmt, linear, path, figureMin } from "./kit";

const D2R = Math.PI / 180;

/** Shade-free 9:00–15:00 pitch for equator-facing rows in the northern hemisphere. */
const southRows = (lat: number, tiltDeg: number, widthM: number) =>
  shadeFreePitch({ widthM, tiltDeg, facingDeg: 180, tracker: false, blocks: 2 }, lat);

/* ======================================================= row spacing */

export function RowSpacingFigure() {
  const [lat, setLat] = useState(35);
  const [tilt, setTilt] = useState(25);
  const [len, setLen] = useState(2.3);

  const { pitchM: pitch, sunDeg: gammaDeg } = southRows(lat, tilt, len);
  const depth = len * Math.cos(tilt * D2R);
  const height = len * Math.sin(tilt * D2R);
  const shadowRun = pitch - depth;

  // section drawing: south on the left, rows face the sun
  const W = 640;
  const H = 200;
  const groundY = 150;
  const worldW = pitch + depth + 1.2;
  const s = Math.min(560 / worldW, 110 / Math.max(height, 0.4));
  const X = (m: number) => 50 + m * s;
  const Y = (m: number) => groundY - m * s;
  const rayLen = 50 + pitch * s; // px back toward the sun from row B's foot
  const rayEnd = { x: X(pitch) - rayLen * Math.cos(gammaDeg * D2R), y: groundY - rayLen * Math.sin(gammaDeg * D2R) };

  const curve = useMemo(() => {
    const out: [number, number][] = [];
    for (let l = 0; l <= 65; l += 0.5) out.push([l, southRows(l, tilt, len).pitchM]);
    return out;
  }, [len, tilt]);
  const flooredFrom = useMemo(() => curve.find(([l]) => southRows(l, 25, 1).floored)?.[0] ?? 65, [curve]);
  const yMax = Math.max(8, Math.ceil(Math.max(...curve.map((c) => c[1])) / 2) * 2);

  return (
    <Figure
      title="Fig. — Shade-free 9:00–15:00 row pitch, drawn to scale"
      controls={
        <>
          <Range label="Latitude" value={lat} min={0} max={65} unit="°" onChange={setLat} />
          <Range label="Tilt θ" value={tilt} min={0} max={45} unit="°" onChange={setTilt} />
          <Range label="Panel slope length h" value={len} min={1} max={4.6} step={0.1} digits={1} unit=" m" onChange={setLen} />
        </>
      }
      stats={
        <>
          <Stat label="Design sun angle γ" value={fmt(gammaDeg, 1)} unit="°" hint="winter solstice 9:00, ≥ 5°" />
          <Stat label="Row pitch" value={fmt(pitch, 2)} unit=" m" />
          <Stat label="Shadow clearance" value={fmt(shadowRun, 2)} unit=" m" />
          <Stat label="GCR (h ÷ pitch)" value={fmt((len / pitch) * 100, 0)} unit="%" />
        </>
      }
      caption="Computed with the same shadeFreePitch() the row pitch optimizer uses for its “Shade-free 9–15 h” goal. The ray grazes the top edge of the front row and lands exactly at the foot of the next row — any tighter and the back row starts losing its bottom cells inside the 9:00–15:00 window. Outside it, a little shading remains. The lower chart shows why high-latitude sites need so much more land."
    >
      <svg viewBox={`0 0 ${W} ${H}`} style={figureMin(W)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Cross-section of two panel rows with the design sun ray">
        <ArrowDefs id="rs-dim" color={C.muted} />
        <defs>
          <clipPath id="rs-clip">
            <rect x={0} y={0} width={W} height={groundY} />
          </clipPath>
        </defs>
        <text x={8} y={groundY + 30} fontSize={10.5} fill={C.muted}>
          ← south (equator side)
        </text>
        <text x={W - 8} y={groundY + 30} textAnchor="end" fontSize={10.5} fill={C.muted}>
          north →
        </text>
        {/* shadow on ground */}
        <rect x={X(depth)} y={groundY - 3} width={shadowRun * s} height={3} fill={C.ink} opacity={0.25} />
        <line x1={0} x2={W} y1={groundY} y2={groundY} stroke={C.muted} strokeWidth={1.5} />
        {/* sun ray */}
        <g clipPath="url(#rs-clip)">
          <line x1={X(pitch)} y1={groundY} x2={rayEnd.x} y2={rayEnd.y} stroke={C.sun} strokeWidth={1.5} strokeDasharray="5 4" />
        </g>
        {(() => {
          // sun sits on the ray, pulled down into view when the ray leaves the top edge
          const sy = Math.max(rayEnd.y, 16);
          const sx = X(pitch) - (groundY - sy) / Math.tan(gammaDeg * D2R);
          return sx > 12 ? <circle cx={sx} cy={sy} r={8} fill={C.sun} stroke={C.surface} strokeWidth={2} /> : null;
        })()}
        {/* rows */}
        {[0, pitch].map((o, i) => (
          <g key={i}>
            <line x1={X(o + depth)} x2={X(o + depth)} y1={groundY} y2={Y(height)} stroke={C.muted} strokeWidth={1.5} />
            <line x1={X(o)} y1={groundY} x2={X(o + depth)} y2={Y(height)} stroke={C.blue} strokeWidth={6} strokeLinecap="round" />
          </g>
        ))}
        {/* γ arc at row B foot */}
        <path
          d={`M${X(pitch) - 34},${groundY} A34,34 0 0 1 ${X(pitch) - 34 * Math.cos(gammaDeg * D2R)},${groundY - 34 * Math.sin(gammaDeg * D2R)}`}
          fill="none"
          stroke={C.sun}
          strokeWidth={1.5}
        />
        <text x={X(pitch) - 42} y={groundY - 6} textAnchor="end" fontSize={11} fill={C.ink}>
          γ = {fmt(gammaDeg, 1)}°
        </text>
        {/* height dimension */}
        <line x1={X(depth) + 8} x2={X(depth) + 8} y1={groundY} y2={Y(height)} stroke={C.muted} markerStart="url(#rs-dim)" markerEnd="url(#rs-dim)" />
        <text x={X(depth) + 13} y={(groundY + Y(height)) / 2 + 4} fontSize={10.5} fill={C.muted}>
          h·sinθ
        </text>
        {/* pitch dimension */}
        {[
          { a: 0, b: depth, label: "h·cosθ", yy: groundY + 12 },
          { a: depth, b: pitch, label: "h·sinθ / tanγ", yy: groundY + 12 },
          { a: 0, b: pitch, label: `pitch = ${fmt(pitch, 2)} m`, yy: groundY + 42 },
        ].map((d) => (
          <g key={d.label}>
            <line x1={X(d.a)} x2={X(d.b)} y1={d.yy} y2={d.yy} stroke={C.muted} markerStart="url(#rs-dim)" markerEnd="url(#rs-dim)" />
            <text x={(X(d.a) + X(d.b)) / 2} y={d.yy - 3} textAnchor="middle" fontSize={10.5} fill={d.label.startsWith("pitch") ? C.ink : C.muted} fontWeight={d.label.startsWith("pitch") ? 600 : 400}>
              {X(d.b) - X(d.a) > 60 || d.label.startsWith("pitch") ? d.label : ""}
            </text>
          </g>
        ))}
      </svg>
      <Plot
        ariaLabel="Minimum row pitch versus latitude"
        height={170}
        xDomain={[0, 65]}
        yDomain={[0, yMax]}
        xLabel="latitude (°)"
        yLabel="shade-free pitch (m)"
        hover={(l) => {
          const p = southRows(l, tilt, len).pitchM;
          return { x: l, title: `Latitude ${fmt(l)}°`, rows: [{ label: "Pitch", value: `${fmt(p, 2)} m`, color: C.blue, y: p }, { label: "GCR", value: `${fmt((len / p) * 100)}%` }] };
        }}
      >
        {({ x, y }) => (
          <>
            <path d={path(curve.map(([l, p]) => [x(l), y(Math.min(p, yMax))]))} stroke={C.blue} strokeWidth={2} fill="none" />
            <circle cx={x(lat)} cy={y(Math.min(pitch, yMax))} r={5} fill={C.blue} stroke={C.surface} strokeWidth={2} />
            <line x1={x(flooredFrom)} x2={x(flooredFrom)} y1={y(0)} y2={y(yMax)} stroke={C.axis} strokeDasharray="3 3" />
            <text x={x(flooredFrom) - 4} y={y(yMax) + 10} textAnchor="end" fontSize={10} fill={C.muted}>
              γ floored at 5° →
            </text>
          </>
        )}
      </Plot>
    </Figure>
  );
}

/* ================================================== E-W vs south output */

type Season = "jun" | "mar" | "dec";
const SEASON_DATE: Record<Season, Date> = {
  jun: new Date(Date.UTC(2026, 5, 21)),
  mar: new Date(Date.UTC(2026, 2, 20)),
  dec: new Date(Date.UTC(2026, 11, 21)),
};

const EW_GCR = 0.9;
const MODULE_KWP_PER_M2 = 0.21;

export function EwVsSouthFigure() {
  const [lat, setLat] = useState(40);
  const [season, setSeason] = useState<Season>("mar");
  const [basis, setBasis] = useState<"kwp" | "roof">("kwp");

  const southGcr = 2.3 / southRows(lat, 25, 2.3).pitchM;
  const scale = basis === "kwp" ? { s: 1, ew: 1 } : { s: 100 * southGcr * MODULE_KWP_PER_M2, ew: 100 * EW_GCR * MODULE_KWP_PER_M2 };

  const data = useMemo(() => {
    const out: { h: number; s: number; ew: number }[] = [];
    for (let h = 4; h <= 20; h += 0.25) {
      const sp = computeSunPosition(lat, h, SEASON_DATE[season]);
      const s = poa(sp.altitudeDeg, sp.azimuthCompassDeg, 25, 180);
      const ew = (poa(sp.altitudeDeg, sp.azimuthCompassDeg, 10, 90) + poa(sp.altitudeDeg, sp.azimuthCompassDeg, 10, 270)) / 2;
      out.push({ h, s, ew });
    }
    return out;
  }, [lat, season]);

  const pts = data.map((d) => ({ h: d.h, s: d.s * scale.s, ew: d.ew * scale.ew }));
  const daily = (k: "s" | "ew") => pts.reduce((a, d) => a + d[k] * 0.25, 0);
  const yMax = Math.max(...pts.map((d) => Math.max(d.s, d.ew))) * 1.12 || 1;
  const unit = basis === "kwp" ? "kW/kWp" : "kW";
  const dUnit = basis === "kwp" ? " kWh/kWp" : " kWh";

  return (
    <Figure
      title="Fig. — South-facing rows vs E-W tents, clear-sky day"
      controls={
        <>
          <Range label="Latitude" value={lat} min={10} max={60} unit="° N" onChange={setLat} />
          <Segmented
            label="Day"
            value={season}
            onChange={setSeason}
            options={[
              { value: "dec", label: "Dec 21" },
              { value: "mar", label: "Equinox" },
              { value: "jun", label: "Jun 21" },
            ]}
          />
          <Segmented
            label="Normalize by"
            value={basis}
            onChange={setBasis}
            options={[
              { value: "kwp", label: "per kWp" },
              { value: "roof", label: "per 100 m² roof" },
            ]}
          />
        </>
      }
      stats={
        <>
          <Stat label="South 25° daily" value={fmt(daily("s"), basis === "kwp" ? 2 : 0)} unit={dUnit} />
          <Stat label="E-W 10° daily" value={fmt(daily("ew"), basis === "kwp" ? 2 : 0)} unit={dUnit} />
          <Stat label="E-W vs south" value={`${daily("ew") >= daily("s") ? "+" : "−"}${fmt(Math.abs(daily("ew") / daily("s") - 1) * 100, 0)}`} unit="%" />
          <Stat label="GCR south / E-W" value={`${fmt(southGcr * 100)}% / ${fmt(EW_GCR * 100)}%`} />
        </>
      }
      caption={
        <>
          Clear-sky plane-of-array irradiance from the app&rsquo;s solar-position code. Per kWp, south rows win (a
          taller, higher-energy midday peak) — most of all in winter. Switch to &ldquo;per 100 m² roof&rdquo; and
          E-W wins: tents need no shadow gap, so the same roof holds roughly{" "}
          {fmt(EW_GCR / southGcr, 1)}× the capacity. South GCR uses the shade-free 9:00–15:00 pitch for 25° tilt at this latitude. A clear-sky day exaggerates the per-kWp gap; with real, more diffuse weather the annual difference is typically 3–8%.
        </>
      }
    >
      <svg viewBox="0 0 640 64" style={figureMin(640)} className="block h-auto w-full max-sm:min-w-(--figure-min)" aria-hidden>
        <g transform="translate(40,0)">
          <text x={0} y={12} fontSize={10.5} fill={C.muted}>
            South-facing rows (with shadow gaps)
          </text>
          <line x1={0} x2={250} y1={54} y2={54} stroke={C.muted} />
          {[0, 1, 2].map((i) => (
            <line key={i} x1={10 + i * 90} y1={54} x2={46 + i * 90} y2={34} stroke={C.sun} strokeWidth={5} strokeLinecap="round" />
          ))}
        </g>
        <g transform="translate(350,0)">
          <text x={0} y={12} fontSize={10.5} fill={C.muted}>
            E-W tents (back-to-back, no gap)
          </text>
          <line x1={0} x2={250} y1={54} y2={54} stroke={C.muted} />
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M${6 + i * 48},54 L${27 + i * 48},44 L${48 + i * 48},54`} fill="none" stroke={C.blue} strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round" />
          ))}
        </g>
      </svg>
      <Plot
        ariaLabel="Daily power curve for south-facing and east-west layouts"
        height={230}
        xDomain={[4, 20]}
        yDomain={[0, yMax]}
        xTicks={[4, 6, 8, 10, 12, 14, 16, 18, 20]}
        xFmt={(v) => `${v}:00`}
        yFmt={(v) => fmt(v, basis === "kwp" ? 1 : 0)}
        xLabel="solar time"
        yLabel={`output (${unit})`}
        hover={(h) => {
          const d = pts.reduce((b, q) => (Math.abs(q.h - h) < Math.abs(b.h - h) ? q : b), pts[0]);
          const dg = basis === "kwp" ? 2 : 1;
          return {
            x: d.h,
            title: `${Math.floor(d.h)}:${String(Math.round((d.h % 1) * 60)).padStart(2, "0")}`,
            rows: [
              { label: "South 25°", value: `${fmt(d.s, dg)} ${unit}`, color: C.sun, y: d.s },
              { label: "E-W 10°", value: `${fmt(d.ew, dg)} ${unit}`, color: C.blue, y: d.ew },
            ],
          };
        }}
      >
        {({ x, y, ih }) => {
          const s = pts.map((d) => [x(d.h), y(d.s)] as [number, number]);
          const e = pts.map((d) => [x(d.h), y(d.ew)] as [number, number]);
          return (
            <>
              <path d={`${path(s)}L${x(20)},${ih}L${x(4)},${ih}Z`} fill={C.sun} opacity={0.1} />
              <path d={`${path(e)}L${x(20)},${ih}L${x(4)},${ih}Z`} fill={C.blue} opacity={0.1} />
              <path d={path(s)} stroke={C.sun} strokeWidth={2} fill="none" />
              <path d={path(e)} stroke={C.blue} strokeWidth={2} fill="none" />
            </>
          );
        }}
      </Plot>
      <Legend
        items={[
          { label: "South-facing, 25° tilt", color: C.sun },
          { label: "E-W pair, 10° tilt", color: C.blue },
        ]}
      />
    </Figure>
  );
}

/* ====================================================== coverage plan */

const SITE_EW = 120;
const SITE_NS = 70;
const ROW_SLOPE = 2.3; // m, two modules landscape / one portrait
const ROW_TILT = 20;
const WP_PER_M2 = 210;

export function CoverageFigure() {
  const [setback, setSetback] = useState(5);
  const [pitch, setPitch] = useState(5);

  const rowDepth = ROW_SLOPE * Math.cos(ROW_TILT * D2R);
  const uEW = Math.max(0, SITE_EW - 2 * setback);
  const uNS = Math.max(0, SITE_NS - 2 * setback);
  const rows = uNS >= rowDepth ? Math.floor((uNS - rowDepth) / pitch) + 1 : 0;
  const panelArea = rows * uEW * ROW_SLOPE;
  const siteArea = SITE_EW * SITE_NS;
  const usable = uEW * uNS;
  const coverage = Math.min(1, rowDepth / pitch);
  const scr = usable / siteArea;
  const intensity = (panelArea * WP_PER_M2) / siteArea;

  const W = 640;
  const s = 540 / SITE_EW;
  const H = SITE_NS * s + 40;
  const X = linear(0, SITE_EW, 50, 50 + SITE_EW * s);
  const Y = linear(0, SITE_NS, 16, 16 + SITE_NS * s);

  return (
    <Figure
      title="Fig. — Plan view: setback, rows and the three ratios"
      controls={
        <>
          <Range label="Edge setback" value={setback} min={0} max={12} step={0.5} digits={1} unit=" m" onChange={setSetback} />
          <Range label="Row pitch" value={pitch} min={2.5} max={10} step={0.1} digits={1} unit=" m" onChange={setPitch} />
        </>
      }
      stats={
        <>
          <Stat label="Rows" value={fmt(rows)} />
          <Stat label="Ground coverage" value={fmt(coverage * 100, 0)} unit="%" hint="row depth ÷ pitch" />
          <Stat label="SCR" value={fmt(scr * 100, 0)} unit="%" hint="usable ÷ site" />
          <Stat label="Land intensity" value={fmt(intensity, 0)} unit=" Wp/m²" hint="installed Wp ÷ site" />
          <Stat label="Installed" value={fmt((panelArea * WP_PER_M2) / 1e6, 2)} unit=" MWp" />
        </>
      }
      caption={`A ${SITE_EW} × ${SITE_NS} m site with ${ROW_SLOPE} m-deep rows at ${ROW_TILT}° tilt and ${WP_PER_M2} Wp/m² modules. Setback eats area from all four edges at once (SCR), pitch sets how densely the remaining area is packed (ground coverage), and land intensity combines both into one number for the whole site.`}
    >
      <svg viewBox={`0 0 ${W} ${H}`} style={figureMin(W)} className="block h-auto w-full max-sm:min-w-(--figure-min)" role="img" aria-label="Plan view of a solar site with setback band and panel rows">
        <defs>
          <pattern id="cov-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke={C.red} strokeWidth="1.2" opacity="0.45" />
          </pattern>
        </defs>
        <rect x={X(0)} y={Y(0)} width={SITE_EW * s} height={SITE_NS * s} fill="url(#cov-hatch)" stroke={C.ink} strokeWidth={1.5} />
        <rect x={X(setback)} y={Y(setback)} width={uEW * s} height={uNS * s} fill={C.surface} stroke={C.muted} strokeDasharray="4 3" />
        {Array.from({ length: rows }, (_, i) => {
          // rows are packed from the south (bottom) edge of the usable area
          const yS = SITE_NS - setback - i * pitch;
          return <rect key={i} x={X(setback)} y={Y(yS - rowDepth)} width={uEW * s} height={Math.max(1, rowDepth * s)} fill={C.blue} opacity={0.85} />;
        })}
        <text x={X(0) - 8} y={Y(SITE_NS / 2)} textAnchor="end" fontSize={10.5} fill={C.muted}>
          {SITE_NS} m
        </text>
        <text x={X(SITE_EW / 2)} y={Y(SITE_NS) + 16} textAnchor="middle" fontSize={10.5} fill={C.muted}>
          {SITE_EW} m
        </text>
        <g transform={`translate(${X(SITE_EW) + 26},${Y(0) + 6})`}>
          <path d="M0,18 L6,0 L12,18 L6,13 z" fill={C.ink} />
          <text x={6} y={32} textAnchor="middle" fontSize={10.5} fill={C.ink}>
            N
          </text>
        </g>
        {setback >= 3 && (
          <text x={X(setback / 2)} y={Y(SITE_NS / 2)} textAnchor="middle" fontSize={9.5} fill={C.ink} transform={`rotate(-90 ${X(setback / 2)} ${Y(SITE_NS / 2)})`}>
            setback
          </text>
        )}
      </svg>
      <Legend
        items={[
          { label: "Panel rows", color: C.blue, kind: "bar" },
          { label: "Setback (unusable)", color: C.red, kind: "area" },
        ]}
      />
    </Figure>
  );
}
