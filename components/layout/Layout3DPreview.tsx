"use client";

import { useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Scene, type SceneMount } from "@/components/threed";
import { ThreeErrorBoundary } from "@/components/threed/ThreeErrorBoundary";
import { samplePanelGrid, pvgisAzimuthToCompassDeg } from "@/lib/samplePanelGrid";
import { computeSunPosition } from "@/lib/sunPosition";
import { resolvePanelOrientation } from "@/lib/tracking";
import { tableGeometry } from "@/lib/sitePlan";
import type { LayoutSnapshot } from "@/lib/store";
import { electricalSample, electricalScene, inverterReference, liveInverter, type Facing } from "@/lib/electricalView";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { IvCurvePanel } from "./IvCurvePanel";
import { SystemChain } from "./SystemChain";
import { useDayPlayer } from "./useDayPlayer";
import { InfoTip } from "@/components/ui/info-tip";

function formatClock(hour: number): string {
  const minutes = Math.round(hour * 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const TRACKING_LABEL: Record<0 | 1 | 2, string> = { 0: "Fixed", 1: "Single-Axis", 2: "Dual-Axis" };

function mountLabel(mount: SceneMount): string {
  switch (mount) {
    case "farm":
      return "Solar Farm";
    case "rooftop-flat":
      return "Rooftop · Flat";
    case "rooftop-pitched":
      return "Rooftop · Pitched";
    case "fpv":
      return "Floating (FPV)";
  }
}

/** Illustrative 3D view shown with the results of a polygon calculation: up
 * to 30 modules with the real module size, spacing, tilt, mount and sun angle,
 * not the full site. Advanced results also show the strings, inverter and grid
 * connection, with the inverter's live I-V curve. */
export function Layout3DPreview({
  snapshot,
  expectElectrical = false,
}: {
  snapshot: LayoutSnapshot;
  /** Says how to get the electrical view if this result was saved without it. */
  expectElectrical?: boolean;
}) {
  const { layout, orient, latDeg, modules, electrical } = snapshot;
  const { hour: hourOfDay, setHour, playing, setPlaying } = useDayPlayer(12);
  const [showMarkers, setShowMarkers] = useState(true);

  const mount: SceneMount = orient.fpv
    ? "fpv"
    : orient.rooftop
      ? layout.roofType === "pitched"
        ? "rooftop-pitched"
        : "rooftop-flat"
      : "farm";

  const table = useMemo(() => tableGeometry(layout, orient), [layout, orient]);
  const grid = useMemo(
    () =>
      table &&
      samplePanelGrid({
        modLenM: layout.modLenM,
        modWidM: layout.modWidM,
        pitchM: table.pitchM,
        setbackM: layout.setbackM,
        tiltDeg: orient.tilt,
        orientation: layout.orientation,
        mode: table.mode,
        ewGapM: layout.ewGapM,
        azimuthDeg: orient.azimuth,
        rooftop: orient.rooftop,
        roofType: layout.roofType,
        ...(electrical && electricalSample(electrical, table.mode === "ew")),
      }),
    [table, layout, orient, electrical],
  );

  const sun = useMemo(() => computeSunPosition(latDeg, hourOfDay), [latDeg, hourOfDay]);

  const orientationOverride = useMemo(() => {
    if (orient.tracking === 0) return undefined;
    const compassAzimuth = pvgisAzimuthToCompassDeg(orient.azimuth);
    return resolvePanelOrientation({
      tracking: orient.tracking,
      fixedTiltDeg: orient.tilt,
      fixedAzimuthCompassDeg: compassAzimuth,
      axisAzimuthCompassDeg: compassAzimuth,
      hourOfDay,
      sunAltitudeDeg: sun.altitudeDeg,
      sunAzimuthCompassDeg: sun.azimuthCompassDeg,
    });
  }, [orient, hourOfDay, sun]);

  const ewPairs = table?.mode === "ew";
  const perString = electrical ? Math.min(electrical.mps, ewPairs ? 5 : 10) : 0;
  const sceneElectrical = useMemo(() => {
    if (!electrical || !grid || perString === 0) return undefined;
    const strings = Math.min(electrical.strPerInv, Math.floor(grid.panels.length / perString));
    return electricalScene(electrical, { perString, strings });
  }, [electrical, grid, perString]);

  const reference = useMemo(() => (electrical ? inverterReference(electrical) : null), [electrical]);
  const facingDeg = table?.facingDeg;
  const live = useMemo(() => {
    if (!electrical || facingDeg === undefined) return null;
    const facings: Facing[] = orientationOverride
      ? [orientationOverride]
      : ewPairs
        ? [-90, 90].map((turn) => ({ tiltDeg: orient.tilt, azimuthCompassDeg: facingDeg + turn }))
        : [{ tiltDeg: orient.tilt, azimuthCompassDeg: facingDeg }];
    return liveInverter(electrical, facings, sun, orient.rooftop);
  }, [electrical, facingDeg, orientationOverride, ewPairs, orient, sun]);

  if (!table || !grid) return null;
  const isNight = sun.altitudeDeg < -2;

  return (
    <AnnotatedCard accent="solar" className="space-y-3">
      <AnnotationLabel info="layout3d">3D layout</AnnotationLabel>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] text-ink-600 sm:grid-cols-4">
        <span>
          Module W × L <InfoTip id="moduleSize" />
        </span>
        <span className="text-ink-900">
          {layout.modWidM.toFixed(2)} × {layout.modLenM.toFixed(2)} m
        </span>
        <span>
          Row pitch <InfoTip id="rowPitch" />
        </span>
        <span className="text-ink-900">{table.pitchM.toFixed(2)} m</span>
        <span>
          Edge setback <InfoTip id="edgeSetback" />
        </span>
        <span className="text-ink-900">{layout.setbackM.toFixed(2)} m</span>
        <span>Shown here</span>
        <span className="text-ink-900">
          {grid.panels.length} of {modules.toLocaleString("en-US")} modules
        </span>
        <span>
          Tracking <InfoTip id="trackingType" />
        </span>
        <span className="text-ink-900">{TRACKING_LABEL[orient.tracking]}</span>
        <span>
          Mount <InfoTip id="systemType" />
        </span>
        <span className="text-ink-900">{mountLabel(mount)}</span>
      </div>

      <div className="relative border border-paper-200">
        <div className="h-[340px] sm:h-[480px]">
        <ThreeErrorBoundary>
          <Scene
            panels={grid.panels}
            groundBounds={grid.groundBounds}
            panelWidthM={grid.panelWidthM}
            panelLengthM={grid.panelLengthM}
            tiltDeg={grid.tiltDeg}
            setbackM={grid.setbackM}
            sunAltitudeDeg={sun.altitudeDeg}
            sunAzimuthCompassDeg={sun.azimuthCompassDeg}
            mount={mount}
            orientationOverride={orientationOverride}
            siteFacingDeg={table.facingDeg}
            ewPairs={ewPairs}
            cols={electrical && perString}
            electrical={sceneElectrical}
            flow={electrical && live ? Math.min(1, live.op.dcW / electrical.inverter.Pdco_W) : 0}
            showMarkers={showMarkers}
          />
        </ThreeErrorBoundary>
        </div>

        <div className="pointer-events-none z-20 flex flex-col justify-end sm:absolute sm:inset-3">
          <div className="pointer-events-auto flex flex-col gap-2 border-paper-200 bg-card/95 p-3 max-sm:border-t sm:max-w-xs sm:border sm:shadow-draft sm:backdrop-blur">
            <div className="flex items-center justify-between font-mono text-[11px] text-ink-600">
              <span className="tracking-wide uppercase">Time of day</span>
              <span className="font-semibold text-ink-900">{formatClock(hourOfDay)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="solar"
                aria-label={playing ? "Pause the day" : "Play the day"}
                onClick={() => setPlaying(!playing)}
              >
                {playing ? <Pause /> : <Play />}
              </Button>
              <input
                type="range"
                aria-label="Time of day"
                min={0}
                max={24}
                step={0.1}
                value={hourOfDay}
                onChange={(e) => {
                  setPlaying(false);
                  setHour(Number(e.target.value));
                }}
                className="w-full min-w-0"
              />
            </div>
            <div className="font-mono text-[10px] text-ink-500">
              Sun altitude {sun.altitudeDeg.toFixed(1)}°{isNight && " · Night, moonlight"}
            </div>
            {electrical && (
              <label className="flex items-center gap-2 text-xs text-ink-600">
                <Switch size="sm" checked={showMarkers} onCheckedChange={setShowMarkers} />
                System markers
              </label>
            )}
          </div>
        </div>
      </div>

      {sceneElectrical && <SystemChain items={sceneElectrical.chain} />}

      <p className="text-xs text-ink-600">
        A sample of your layout with the real module size, spacing and orientation. <span className="pointer-coarse:hidden">Drag to orbit, scroll to zoom.</span>
        <span className="hidden pointer-coarse:inline">Swipe sideways to turn it. Use two fingers to tilt and zoom.</span>
        {electrical && " Cables are drawn thicker than real ones, and their routes are only an example."}
      </p>

      {electrical && live && reference && (
        <IvCurvePanel
          curve={live.curve}
          reference={reference.reference}
          op={live.op}
          inverter={electrical.inverter}
          vMax={reference.vMax}
          iMax={reference.iMax}
          poaWm2={live.poaWm2}
          cellC={live.cellC}
        />
      )}
      {electrical && !live && (
        <p className="text-xs text-ink-600">
          No I-V curve: this module&apos;s diode values could not be loaded. Run the simulation again to retry.
        </p>
      )}
      {!electrical && expectElectrical && (
        <p className="text-xs text-ink-600">
          Run the simulation again to see the strings, inverter, grid connection and I-V curve.
        </p>
      )}
    </AnnotatedCard>
  );
}
