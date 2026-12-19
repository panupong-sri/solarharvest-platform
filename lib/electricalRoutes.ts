/**
 * Where the illustrative wiring of the 3D layout runs: each drawn string to
 * the inverter, then AC to the grid connection and the pole. Plain geometry
 * in the site's local frame (x = along the rows, y = up, z = towards the
 * viewer's south), with no three.js, so it can be tested on its own.
 */

export type P3 = [number, number, number];
export type RouteRect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Systems at or above this AC size connect through their own transformer. */
export const TRANSFORMER_MIN_W = 500_000;
/** Inverters above this are drawn as a floor-standing central unit. */
export const CENTRAL_INVERTER_MIN_W = 350_000;

/** Extra room inside the farm fence for the inverter. */
export const FARM_SERVICE_STRIP_M = 2.6;
export const FPV_SERVICE_FLOAT_M = 2.4;
/** Height of the meter or inverter box above the floor it stands on. */
const BOX_Y = 0.95;

export type RouteSite =
  | { mount: "farm"; array: RouteRect }
  | { mount: "rooftop-flat"; array: RouteRect; roof: RouteRect; deckY: number }
  | { mount: "rooftop-pitched"; houseW: number; halfDepth: number; wallH: number; overhang: number }
  | { mount: "fpv"; array: RouteRect; shoreR: number };

export type ElectricalRoutes = {
  /** Both conductors of every string, from the far module to the inverter. */
  strings: { plus: P3[]; minus: P3[] }[];
  /** `pos` is the middle of a string inverter's box. */
  inverter: { pos: P3; floorY: number; rotY: number; onWall: boolean };
  ac: P3[];
  grid: { kind: "meter" | "transformer"; pos: P3; floorY: number; rotY: number; onWall: boolean };
  /** Grid connection up to the pole top. */
  feed: P3[];
  pole: { base: P3; topY: number; /** Direction the line leaves in. */ out: 1 | -1 };
  /** Span of AC cable carried on floats. */
  waterCable: { x0: number; x1: number; z: number } | null;
  extent: RouteRect;
};

const EAST = Math.PI / 2;
const last = <T,>(a: T[]): T => a[a.length - 1];

/** `terminals[k]` lists string k's connection points, nearest the inverter
 * first: the left end (-x) on a farm, the right end (+x) elsewhere. */
export function electricalRoutes(site: RouteSite, terminals: P3[][], transformer: boolean): ElectricalRoutes {
  const kind = transformer ? "transformer" : "meter";
  const poleH = transformer ? 9 : 6.5;

  const build = (toInverter: (near: P3, k: number, shift: number) => P3[]) =>
    terminals.map((t, k) => {
      const run = [...t].reverse();
      const lower = run.map(([x, y, z]): P3 => [x, y - 0.07, z]);
      return {
        plus: [...run, ...toInverter(last(run), k, 0)],
        minus: [...lower, ...toInverter(last(lower), k, 0.045)],
      };
    });

  if (site.mount === "farm") {
    const { array } = site;
    const zc = (array.minZ + array.maxZ) / 2;
    const inv: P3 = [array.minX - 1.4, BOX_Y, zc];
    const fenceX = array.minX - FARM_SERVICE_STRIP_M;
    const grid: P3 = [fenceX - 2.6, transformer ? 0 : BOX_Y, array.maxZ - 1.3];
    const entry: P3 = transformer ? [grid[0] + 1.5, 0.5, grid[2]] : [grid[0], 0.65, grid[2]];
    const pole: P3 = [grid[0] - 5, 0, grid[2] - 1.5];
    return {
      strings: build(([x, y, z], k, s) => {
        const cx = x - 0.3 - k * 0.1 - s;
        const iz = zc + (k - (terminals.length - 1) / 2) * 0.1 + s;
        return [
          [cx, y, z],
          [cx, 0.08 + s, z],
          [cx, 0.08 + s, iz],
          [inv[0] + 0.05, 0.08 + s, iz],
          [inv[0] + 0.05, inv[1] - 0.3, iz],
        ];
      }),
      inverter: { pos: inv, floorY: 0, rotY: EAST, onWall: false },
      ac: [
        [inv[0] - 0.08, inv[1] - 0.3, zc],
        [inv[0] - 0.08, 0.06, zc],
        [inv[0] - 0.6, 0.06, zc],
        [inv[0] - 0.6, 0.06, grid[2]],
        [entry[0], 0.06, grid[2]],
        entry,
      ],
      grid: { kind, pos: grid, floorY: 0, rotY: 0, onWall: false },
      feed: transformer
        ? [[grid[0] - 1.2, 2.5, grid[2]], [pole[0], poleH, pole[2]]]
        : [[grid[0], 0.65, grid[2]], [grid[0], 0.06, grid[2]], [pole[0], 0.06, pole[2]], [pole[0], poleH, pole[2]]],
      pole: { base: pole, topY: poleH, out: -1 },
      waterCable: null,
      extent: { minX: pole[0] - 0.8, maxX: array.maxX, minZ: array.minZ, maxZ: array.maxZ },
    };
  }

  if (site.mount === "rooftop-flat") {
    const { roof, deckY } = site;
    const inv: P3 = [roof.maxX - 1.4, deckY + BOX_Y, roof.minZ + 4.35];
    const riserZ = roof.maxZ - 0.35;
    const wallX = roof.maxX + 0.08;
    const trayX = roof.maxX - 0.34;
    const grid: P3 = transformer ? [roof.maxX + 4, 0, riserZ - 1] : [roof.maxX + 0.12, 1.5, riserZ];
    const pole: P3 = [roof.maxX + (transformer ? 9 : 5), 0, (roof.minZ + roof.maxZ) / 2];
    return {
      strings: build(([x, y, z], k, s) => {
        const cx = Math.min(x + 0.25 + k * 0.1 + s, trayX - 0.1);
        const ix = inv[0] + (k - (terminals.length - 1) / 2) * 0.1 + s;
        return [
          [cx, y, z],
          [cx, deckY + 0.08 + s, z],
          [cx, deckY + 0.08 + s, inv[2] + 0.4 + k * 0.07],
          [ix, deckY + 0.08 + s, inv[2] + 0.4 + k * 0.07],
          [ix, deckY + 0.08 + s, inv[2]],
          [ix, inv[1] - 0.3, inv[2]],
        ];
      }),
      inverter: { pos: inv, floorY: deckY, rotY: 0, onWall: false },
      ac: [
        [inv[0] + 0.25, inv[1] - 0.3, inv[2]],
        [inv[0] + 0.25, deckY + 0.1, inv[2]],
        [trayX, deckY + 0.1, inv[2]],
        [trayX, deckY + 0.1, riserZ],
        [trayX, deckY + 0.86, riserZ],
        [wallX, deckY + 0.86, riserZ],
        ...(transformer
          ? ([[wallX, 0.06, riserZ], [wallX, 0.06, grid[2]], [grid[0] - 1.5, 0.06, grid[2]], [grid[0] - 1.5, 0.5, grid[2]]] as P3[])
          : ([[wallX, 1.5, riserZ]] as P3[])),
      ],
      grid: { kind, pos: grid, floorY: 0, rotY: transformer ? 0 : EAST, onWall: !transformer },
      feed: transformer
        ? [[grid[0] + 1.2, 2.5, grid[2]], [pole[0], poleH, pole[2]]]
        : [[wallX, 1.5, riserZ], [wallX, 0.06, riserZ], [pole[0], 0.06, pole[2]], [pole[0], poleH, pole[2]]],
      pole: { base: pole, topY: poleH, out: 1 },
      waterCable: null,
      extent: { ...roof, maxX: pole[0] + 0.8 },
    };
  }

  if (site.mount === "rooftop-pitched") {
    const { houseW, halfDepth, wallH, overhang } = site;
    const wallX = houseW / 2 + 0.06;
    const edgeX = houseW / 2 + overhang + 0.06;
    const inv: P3 = [houseW / 2 + 0.16, 1.55, halfDepth - 0.4];
    const meterZ = -halfDepth + 0.4;
    const grid: P3 = transformer ? [houseW / 2 + 4.5, 0, meterZ] : [houseW / 2 + 0.12, 1.5, meterZ];
    const pole: P3 = [houseW / 2 + (transformer ? 9.5 : 6), 0, meterZ - 1];
    // All strings leave the roof beside the row nearest the eave.
    const low = terminals.map((t) => t[0]).reduce((a, b) => (b[1] < a[1] ? b : a));
    return {
      strings: build(([x, y, z], k, s) => {
        const cx = Math.min(x + 0.12 + k * 0.08 + s, edgeX - 0.1);
        const ez = low[2] - k * 0.1 - s;
        const iz = inv[2] + (k - (terminals.length - 1) / 2) * 0.1 + s;
        // Stay on the roof plane while moving up or down the slope.
        const eaveY = low[1];
        return [
          [cx, y, z],
          [cx, eaveY, low[2]],
          [edgeX + s, eaveY, ez],
          [edgeX + s, wallH - 0.3, ez],
          [wallX, wallH - 0.3, ez],
          [wallX, wallH - 0.3, iz],
          [wallX, inv[1] + 0.3, iz],
        ];
      }),
      inverter: { pos: inv, floorY: 0, rotY: EAST, onWall: true },
      ac: [
        [wallX, inv[1] - 0.3, inv[2]],
        [wallX, 0.7, inv[2]],
        [wallX, 0.7, meterZ],
        ...(transformer
          ? ([[wallX, 0.06, meterZ], [grid[0] - 1.5, 0.06, meterZ], [grid[0] - 1.5, 0.5, meterZ]] as P3[])
          : ([[wallX, 1.5, meterZ]] as P3[])),
      ],
      grid: { kind, pos: grid, floorY: 0, rotY: transformer ? 0 : EAST, onWall: !transformer },
      feed: transformer
        ? [[grid[0] + 1.2, 2.5, meterZ], [pole[0], poleH, pole[2]]]
        : [[wallX, 1.5, meterZ], [wallX, wallH - 0.15, meterZ], [pole[0], poleH, pole[2]]],
      pole: { base: pole, topY: poleH, out: 1 },
      waterCable: null,
      extent: { minX: -houseW / 2 - overhang, maxX: pole[0] + 0.8, minZ: -halfDepth - 1.5, maxZ: halfDepth + 1 },
    };
  }

  const { array, shoreR } = site;
  const zc = (array.minZ + array.maxZ) / 2;
  const floatY = 0.16;
  const inv: P3 = [array.maxX + FPV_SERVICE_FLOAT_M / 2, floatY + BOX_Y, zc];
  const bankY = 0.3;
  const x0 = array.maxX + FPV_SERVICE_FLOAT_M;
  const grid: P3 = [shoreR + 4.5, bankY + (transformer ? 0 : BOX_Y), zc];
  const entryX = transformer ? grid[0] - 1.5 : grid[0];
  const pole: P3 = [grid[0] + 5, bankY, zc - 1.5];
  return {
    strings: build(([x, y, z], k, s) => {
      const cx = x + 0.2 + k * 0.1 + s;
      const iz = zc + (k - (terminals.length - 1) / 2) * 0.1 + s;
      return [
        [cx, y, z],
        [cx, floatY + 0.08 + s, z],
        [cx, floatY + 0.08 + s, iz],
        [inv[0] - 0.05, floatY + 0.08 + s, iz],
        [inv[0] - 0.05, inv[1] - 0.3, iz],
      ];
    }),
    inverter: { pos: inv, floorY: floatY, rotY: EAST, onWall: false },
    ac: [
      [inv[0] + 0.1, inv[1] - 0.3, zc],
      [inv[0] + 0.1, floatY + 0.06, zc],
      [x0, floatY + 0.06, zc],
      [x0 + 0.5, 0.17, zc],
      [shoreR - 0.8, 0.17, zc],
      [shoreR + 1.7, bankY + 0.08, zc],
      [entryX, bankY + 0.08, zc],
      [entryX, bankY + 0.5, zc],
    ],
    grid: { kind, pos: grid, floorY: bankY, rotY: 0, onWall: false },
    feed: transformer
      ? [[grid[0] + 1.2, bankY + 2.5, zc], [pole[0], bankY + poleH, pole[2]]]
      : [
          [grid[0], bankY + 0.5, zc],
          [grid[0], bankY + 0.06, zc],
          [pole[0], bankY + 0.06, pole[2]],
          [pole[0], bankY + poleH, pole[2]],
        ],
    pole: { base: pole, topY: bankY + poleH, out: 1 },
    waterCable: { x0: x0 + 0.5, x1: shoreR - 0.8, z: zc },
    extent: { ...array, maxX: pole[0] + 0.8 },
  };
}
