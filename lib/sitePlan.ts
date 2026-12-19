/**
 * Places individual modules inside a drawn site polygon.
 *
 * Works in a local metric frame centred on the polygon: `u` runs along a
 * panel row, `v` runs across rows (away from the facing direction). For each
 * row, every polygon edge forbids one interval of table positions — the
 * positions where the table would come closer to that edge than the setback.
 * (That set is always a single interval because table and edge are convex.)
 * What remains inside the polygon is packed with tables, so concave sites and
 * angled boundaries are handled exactly and no module overhangs the setback.
 */
import { pvgisAzimuthToCompassDeg } from "./samplePanelGrid";
import type { LatLng, LayoutMode, LayoutOrientation } from "./roofLayout";
import type { Orientation, RoofType } from "./store";

export type XY = { x: number; y: number };

/** Gap between neighbouring modules, metres. */
export const MODULE_GAP_M = 0.02;

export type LayoutGeometryInputs = {
  modLenM: number;
  modWidM: number;
  pitchM: number;
  orientation: LayoutOrientation;
  mode: LayoutMode;
  ewGapM: number;
  roofType: RoofType;
};

export type SitePlanInputs = LayoutGeometryInputs & {
  points: LatLng[];
  modWp: number;
  setbackM: number;
  utilizationPct: number;
  orient: Orientation;
};

export type TableGeometry = {
  mode: LayoutMode;
  /** Modules lie flush on a pitched roof: no row-to-row shading gap. */
  flush: boolean;
  /** Plan-view size of one table (a module, or an E-W pair). */
  tableU: number;
  tableV: number;
  /** Plan-view width of one module along the row. */
  moduleU: number;
  pitchM: number;
  modulesPerTable: 1 | 2;
  /** Compass direction the rows face (perpendicular to the rows). */
  facingDeg: number;
};

/** E-W pairs are a fixed ground/flat-roof structure, so they only apply
 * without tracking and not on a pitched roof. */
export function effectiveMode(mode: LayoutMode, roofType: RoofType, orient: Orientation): LayoutMode {
  const flush = orient.rooftop && roofType === "pitched";
  return mode === "ew" && orient.tracking === 0 && !flush ? "ew" : "standard";
}

/** Compass direction the rows face, shared by the 2D plan and 3D scene.
 * Single-axis rows run along the tracker axis; dual-axis and E-W rows run
 * east–west. */
export function rowFacingDeg(mode: LayoutMode, orient: Orientation): number {
  if (mode === "ew" || orient.tracking === 2) return 180;
  const az = pvgisAzimuthToCompassDeg(orient.azimuth);
  return orient.tracking === 1 ? (az + 270) % 360 : az;
}

export function tableGeometry(inputs: LayoutGeometryInputs, orient: Orientation): TableGeometry | null {
  const { modLenM, modWidM, orientation, roofType } = inputs;
  if (!(modLenM > 0.1) || !(modWidM > 0.1)) return null;
  const mode = effectiveMode(inputs.mode, roofType, orient);
  const flush = orient.rooftop && roofType === "pitched";
  const along = orientation === "portrait" ? modWidM : modLenM;
  const across = orientation === "portrait" ? modLenM : modWidM;
  const tilt = (Math.min(90, Math.max(0, orient.tilt || 0)) * Math.PI) / 180;
  const facingDeg = rowFacingDeg(mode, orient);

  if (mode === "ew") {
    const foot = Math.max(along * Math.cos(tilt), 0.05);
    return {
      mode,
      flush,
      tableU: 2 * foot + Math.max(0, inputs.ewGapM || 0),
      tableV: across,
      moduleU: foot,
      pitchM: Math.max(inputs.pitchM || 0, across + MODULE_GAP_M),
      modulesPerTable: 2,
      facingDeg,
    };
  }
  // Trackers pass through horizontal, so they need their full length.
  const foot = orient.tracking === 0 ? Math.max(across * Math.cos(tilt), 0.05) : across;
  const minPitch = foot + MODULE_GAP_M;
  return {
    mode,
    flush,
    tableU: along,
    tableV: foot,
    moduleU: along,
    pitchM: flush ? minPitch : Math.max(inputs.pitchM || 0, minPitch),
    modulesPerTable: 1,
    facingDeg,
  };
}

/** One unbroken run of tables within a row. */
export type PlanRun = { u0: number; v0: number; count: number };

export type SitePlan = {
  table: TableGeometry;
  /** Site outline in metres, x = east, y = north. */
  outline: XY[];
  runs: PlanRun[];
  rowCount: number;
  /** Modules that fit geometrically — everything drawn in the 2D plan. */
  fitModules: number;
  /** Modules after the utilization allowance — used for capacity. */
  modules: number;
  kwp: number;
  groundCoverage: number;
  /** Local row frame -> east/north metres. */
  toEN: (u: number, v: number) => XY;
};

const EPS = 1e-4;

function pointSegment(px: number, py: number, a: XY, b: XY): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0;
  return Math.hypot(px - a.x - t * dx, py - a.y - t * dy);
}

/** Distance between the axis-aligned box [x0,x1]×[y0,y1] and segment ab. */
export function boxSegmentDistance(x0: number, y0: number, x1: number, y1: number, a: XY, b: XY): number {
  // Liang–Barsky clip: does the segment touch the box?
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let hit = true;
  for (const [p, q] of [
    [-dx, a.x - x0],
    [dx, x1 - a.x],
    [-dy, a.y - y0],
    [dy, y1 - a.y],
  ]) {
    if (p === 0) {
      if (q < 0) hit = false;
    } else if (p < 0) t0 = Math.max(t0, q / p);
    else t1 = Math.min(t1, q / p);
  }
  if (hit && t0 <= t1) return 0;
  const toBox = (p: XY) => Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(y0 - p.y, 0, p.y - y1));
  return Math.min(
    toBox(a),
    toBox(b),
    pointSegment(x0, y0, a, b),
    pointSegment(x1, y0, a, b),
    pointSegment(x0, y1, a, b),
    pointSegment(x1, y1, a, b),
  );
}

export function pointInPolygon(x: number, y: number, poly: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Table positions `u` forbidden by one edge, or null if it never interferes. */
function forbiddenInterval(
  a: XY,
  b: XY,
  v0: number,
  tableU: number,
  tableV: number,
  setback: number,
): [number, number] | null {
  const limit = setback + EPS / 2;
  if (Math.max(a.y, b.y) < v0 - limit || Math.min(a.y, b.y) > v0 + tableV + limit) return null;
  const d = (u: number) => boxSegmentDistance(u + EPS, v0 + EPS, u + tableU - EPS, v0 + tableV - EPS, a, b);
  const outerLo = Math.min(a.x, b.x) - tableU - setback - 1;
  const outerHi = Math.max(a.x, b.x) + setback + 1;

  // d is convex in u: ternary-search its minimum, then bisect each side.
  let lo = outerLo;
  let hi = outerHi;
  for (let i = 0; i < 60; i++) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    const d1 = d(m1);
    const d2 = d(m2);
    if (d1 === 0) lo = hi = m1;
    else if (d2 === 0) lo = hi = m2;
    else if (d1 <= d2) hi = m2;
    else lo = m1;
    if (lo === hi) break;
  }
  const mid = (lo + hi) / 2;
  if (d(mid) >= limit) return null;
  const edge = (outside: number) => {
    let out = outside;
    let inn = mid;
    for (let i = 0; i < 40; i++) {
      const m = (out + inn) / 2;
      if (d(m) >= limit) out = m;
      else inn = m;
    }
    return out;
  };
  return [edge(outerLo), edge(outerHi)];
}

export function computeSitePlan(inputs: SitePlanInputs): SitePlan | null {
  const { points, modWp, orient } = inputs;
  if (points.length < 3) return null;
  const table = tableGeometry(inputs, orient);
  if (!table) return null;
  const setback = Math.max(0, inputs.setbackM || 0);

  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const lng0 = points.reduce((s, p) => s + p.lng, 0) / points.length;
  const mLat = (6378137 * Math.PI) / 180;
  const mLng = mLat * Math.cos((lat0 * Math.PI) / 180);
  const outline = points.map((p) => ({ x: (p.lng - lng0) * mLng, y: (p.lat - lat0) * mLat }));

  const f = (table.facingDeg * Math.PI) / 180;
  const uAxis = { x: -Math.cos(f), y: Math.sin(f) };
  const vAxis = { x: -Math.sin(f), y: -Math.cos(f) };
  const poly = outline.map((p) => ({ x: p.x * uAxis.x + p.y * uAxis.y, y: p.x * vAxis.x + p.y * vAxis.y }));
  const toEN = (u: number, v: number): XY => ({ x: u * uAxis.x + v * vAxis.x, y: u * uAxis.y + v * vAxis.y });

  const { tableU, tableV, pitchM } = table;
  const us = poly.map((p) => p.x);
  const vs = poly.map((p) => p.y);
  const uMin = Math.min(...us);
  const uMax = Math.max(...us) - tableU;
  const vMax = Math.max(...vs) - setback - tableV;
  const step = tableU + MODULE_GAP_M;

  const runs: PlanRun[] = [];
  let rowCount = 0;
  let tables = 0;
  for (let v0 = Math.min(...vs) + setback; v0 <= vMax + EPS; v0 += pitchM) {
    const blocked: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const iv = forbiddenInterval(poly[i], poly[(i + 1) % poly.length], v0, tableU, tableV, setback);
      if (iv) blocked.push(iv);
    }
    blocked.sort((p, q) => p[0] - q[0]);
    blocked.push([uMax + EPS, Infinity]);
    let start = uMin - EPS;
    let used = false;
    for (const [b0, b1] of blocked) {
      if (b0 >= start) {
        const mid = (start + b0) / 2;
        if (pointInPolygon(mid + tableU / 2, v0 + tableV / 2, poly)) {
          const count = Math.floor((b0 - start + EPS) / step) + 1;
          runs.push({ u0: start, v0, count });
          tables += count;
          used = true;
        }
      }
      start = Math.max(start, b1);
    }
    if (used) rowCount++;
  }

  const fitModules = tables * table.modulesPerTable;
  const util = Math.min(100, Math.max(0, inputs.utilizationPct || 0)) / 100;
  const modules = Math.floor(tables * util + 1e-9) * table.modulesPerTable;
  return {
    table,
    outline,
    runs,
    rowCount,
    fitModules,
    modules,
    kwp: (modules * Math.max(0, modWp || 0)) / 1000,
    groundCoverage:
      table.mode === "ew" ? (2 * table.moduleU * tableV) / (tableU * pitchM) : Math.min(1, tableV / pitchM),
    toEN,
  };
}

/** Corner points (east/north metres) of every module, split by facing so E-W
 * pairs can be drawn in two tones. `tables` draws each run as one strip. */
export function planShapes(plan: SitePlan, detail: "modules" | "strips"): { primary: XY[][]; secondary: XY[][] } {
  const { tableU, tableV, moduleU, mode } = plan.table;
  const step = tableU + MODULE_GAP_M;
  const primary: XY[][] = [];
  const secondary: XY[][] = [];
  const rect = (u0: number, v0: number, w: number) => [
    plan.toEN(u0, v0),
    plan.toEN(u0 + w, v0),
    plan.toEN(u0 + w, v0 + tableV),
    plan.toEN(u0, v0 + tableV),
  ];
  for (const r of plan.runs) {
    if (detail === "strips") {
      primary.push(rect(r.u0, r.v0, r.count * step - MODULE_GAP_M));
      continue;
    }
    for (let i = 0; i < r.count; i++) {
      const u = r.u0 + i * step;
      primary.push(rect(u, r.v0, moduleU));
      if (mode === "ew") secondary.push(rect(u + tableU - moduleU, r.v0, moduleU));
    }
  }
  return { primary, secondary };
}
