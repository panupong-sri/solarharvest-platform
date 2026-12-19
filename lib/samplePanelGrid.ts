import type { LayoutMode, LayoutOrientation } from "./roofLayout";
import type { RoofType } from "./store";

/**
 * Capped, illustrative sample geometry for the Layout 3D preview. Real sites
 * can have 10,000+ modules (see `estimateLayout`'s panel count) — rendering
 * that many instanced meshes in-browser risks breaking the page, so this
 * always produces a fixed-size sample (<= 30 modules) using the same module
 * size / pitch / tilt / setback / orientation / mode the user configured,
 * just laid out on a small standalone patch rather than the drawn polygon.
 */

/** `azimuthDeg` in `LayoutConfigState` follows PVGIS convention (0=South,
 * -90=East, +90=West, matching `SystemConfig.azimuth`/`Compass`), while the
 * 3D scene works entirely in compass-bearing convention (0=North, clockwise,
 * matching `sunLighting.ts`/`sunPosition.ts`). This is the single conversion
 * point between the two. */
export function pvgisAzimuthToCompassDeg(azimuthDeg: number): number {
  return ((azimuthDeg + 180) % 360 + 360) % 360;
}

export type ScenePanelPosition = {
  x: number;
  y: number;
  azimuthCompassDeg: number;
  /** Extra height above the shared `structureHeightM`, meters — only set for
   * flush pitched-roof mounting, where each row sits higher up the slope. */
  zOffsetM?: number;
};
export type GroundBounds = { minX: number; maxX: number; minY: number; maxY: number };

export type SamplePanelGridInputs = {
  modLenM: number;
  modWidM: number;
  pitchM: number;
  setbackM: number;
  tiltDeg: number;
  orientation: LayoutOrientation;
  mode: LayoutMode;
  ewGapM: number;
  /** PVGIS convention — see `pvgisAzimuthToCompassDeg`. */
  azimuthDeg: number;
  rooftop: boolean;
  roofType: RoofType;
  /** Fewer modules per row (E-W: pairs per row) or fewer rows than the
   * standard sample, so each drawn row can stand for one string. */
  cols?: number;
  rows?: number;
};

export type SamplePanelGrid = {
  panels: ScenePanelPosition[];
  panelWidthM: number;
  panelLengthM: number;
  tiltDeg: number;
  groundBounds: GroundBounds;
  setbackM: number;
};

const MODULE_CAP = 30;
const STANDARD_ROWS = 3;
const STANDARD_COLS = 10; // 3 x 10 = 30
const EW_ROWS = 3;
const EW_PAIRS_PER_ROW = 5; // 3 x 5 pairs x 2 modules = 30
const ROW_REVEAL_M = 0.02; // small edge-to-edge gap between modules within a row, for visual separation

/** Sample size along one direction: the standard one, or fewer if asked. */
function sampleCount(asked: number | undefined, standard: number): number {
  return Math.max(1, Math.min(standard, Math.floor(asked ?? standard)));
}

function buildStandardGrid(inputs: SamplePanelGridInputs): SamplePanelGrid {
  const { modLenM, modWidM, pitchM, setbackM, tiltDeg, orientation } = inputs;
  const cols = sampleCount(inputs.cols, STANDARD_COLS);
  const rows = sampleCount(inputs.rows, STANDARD_ROWS);
  const panelEW = orientation === "portrait" ? modWidM : modLenM;
  const panelNS = orientation === "portrait" ? modLenM : modWidM;

  const colsSpan = cols * panelEW + (cols - 1) * ROW_REVEAL_M;
  const rowsSpan = (rows - 1) * pitchM;

  const panels: ScenePanelPosition[] = [];
  for (let r = 0; r < rows; r++) {
    const y = -rowsSpan / 2 + r * pitchM;
    for (let c = 0; c < cols; c++) {
      const x = -colsSpan / 2 + c * (panelEW + ROW_REVEAL_M) + panelEW / 2;
      // South-facing in the local frame; the scene turns the whole site.
      panels.push({ x, y, azimuthCompassDeg: 180 });
    }
  }

  return {
    panels,
    panelWidthM: panelEW,
    panelLengthM: panelNS,
    tiltDeg,
    setbackM,
    groundBounds: {
      minX: -colsSpan / 2 - setbackM,
      maxX: colsSpan / 2 + setbackM,
      minY: -rowsSpan / 2 - panelNS / 2 - setbackM,
      maxY: rowsSpan / 2 + panelNS / 2 + setbackM,
    },
  };
}

/** Flush-mounted pitched-roof sample: no `pitchM` shading spacing (a
 * continuous flush array doesn't need row-to-row shading clearance) — rows
 * are packed edge-to-edge up the slope, each one riding higher up the roof
 * (`zOffsetM`) as the horizontal (map-view) row spacing foreshortens by
 * `cos(tiltDeg)`. */
function buildFlushRoofGrid(inputs: SamplePanelGridInputs, azimuthCompassDeg: number): SamplePanelGrid {
  const { modLenM, modWidM, setbackM, tiltDeg, orientation } = inputs;
  const cols = sampleCount(inputs.cols, STANDARD_COLS);
  const rows = sampleCount(inputs.rows, STANDARD_ROWS);
  const panelEW = orientation === "portrait" ? modWidM : modLenM;
  const panelNS = orientation === "portrait" ? modLenM : modWidM;
  const tiltR = (tiltDeg * Math.PI) / 180;

  const slopeStep = panelNS + ROW_REVEAL_M;
  const horizontalStep = slopeStep * Math.cos(tiltR);
  const verticalStep = slopeStep * Math.sin(tiltR);

  const colsSpan = cols * panelEW + (cols - 1) * ROW_REVEAL_M;
  const rowsSpanHorizontal = (rows - 1) * horizontalStep;

  const panels: ScenePanelPosition[] = [];
  for (let r = 0; r < rows; r++) {
    const y = -rowsSpanHorizontal / 2 + r * horizontalStep;
    const zOffsetM = r * verticalStep;
    for (let c = 0; c < cols; c++) {
      const x = -colsSpan / 2 + c * (panelEW + ROW_REVEAL_M) + panelEW / 2;
      panels.push({ x, y, azimuthCompassDeg, zOffsetM });
    }
  }

  return {
    panels,
    panelWidthM: panelEW,
    panelLengthM: panelNS,
    tiltDeg,
    setbackM,
    groundBounds: {
      minX: -colsSpan / 2 - setbackM,
      maxX: colsSpan / 2 + setbackM,
      minY: -rowsSpanHorizontal / 2 - horizontalStep / 2 - setbackM,
      maxY: rowsSpanHorizontal / 2 + horizontalStep / 2 + setbackM,
    },
  };
}

function buildEwGrid(inputs: SamplePanelGridInputs): SamplePanelGrid {
  const { modLenM, modWidM, pitchM, setbackM, tiltDeg, orientation, ewGapM } = inputs;
  const pairs = sampleCount(inputs.cols, EW_PAIRS_PER_ROW);
  const rows = sampleCount(inputs.rows, EW_ROWS);
  const panelInEW = orientation === "portrait" ? modWidM : modLenM;
  const panelInNS = orientation === "portrait" ? modLenM : modWidM;
  const tiltR = (tiltDeg * Math.PI) / 180;
  const eFoot = panelInEW * Math.cos(tiltR);
  const pairWidth = 2 * eFoot + ewGapM;

  const totalX = pairs * pairWidth;
  const rowsSpan = (rows - 1) * pitchM;

  const panels: ScenePanelPosition[] = [];
  for (let r = 0; r < rows; r++) {
    const y = -rowsSpan / 2 + r * pitchM;
    for (let p = 0; p < pairs; p++) {
      const pairCenterX = -totalX / 2 + pairWidth / 2 + p * pairWidth;
      const xWest = pairCenterX - ewGapM / 2 - eFoot / 2;
      const xEast = pairCenterX + ewGapM / 2 + eFoot / 2;
      // A tent: high edges meet in the middle, each side faces outward.
      panels.push({ x: xWest, y, azimuthCompassDeg: 270 });
      panels.push({ x: xEast, y, azimuthCompassDeg: 90 });
    }
  }

  // E/W-facing modules hinge about a north-south axis, so their "width"
  // (hinge-axis) dimension runs N-S and their sloped "length" runs E-W —
  // matching the panel-local axes the 3D scene orients by azimuth.
  return {
    panels,
    panelWidthM: panelInNS,
    panelLengthM: panelInEW,
    tiltDeg,
    setbackM,
    groundBounds: {
      minX: -totalX / 2 - setbackM,
      maxX: totalX / 2 + setbackM,
      minY: -rowsSpan / 2 - panelInNS / 2 - setbackM,
      maxY: rowsSpan / 2 + panelInNS / 2 + setbackM,
    },
  };
}

/** Builds the capped sample grid. Standard rows are
 * built facing south — `Scene` rotates the whole site to the real facing. E-W pairs mode ignores `azimuthDeg` (rows
 * always alternate east/west by construction). Rooftop + pitched roof uses
 * the flush-mount builder regardless of layout mode — "Standard rows"/"E-W
 * pairs" are ground-mount-specific concepts that don't apply to a flush
 * array laid directly on a sloped roof. */
export function samplePanelGrid(inputs: SamplePanelGridInputs): SamplePanelGrid {
  const azimuthCompassDeg = pvgisAzimuthToCompassDeg(inputs.azimuthDeg);
  if (inputs.rooftop && inputs.roofType === "pitched") return buildFlushRoofGrid(inputs, azimuthCompassDeg);
  if (inputs.mode === "ew") return buildEwGrid(inputs);
  return buildStandardGrid(inputs);
}

export const SAMPLE_MODULE_CAP = MODULE_CAP;
