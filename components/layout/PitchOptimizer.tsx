"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Choice, NumberInput } from "./controls";
import { MIN_SHADE_LIMIT_PCT, optimizePitch, rowLayout, shadeYear, shadingLossPct } from "@/lib/rowShading";
import type { PitchGoal } from "@/lib/rowShading";
import { computeSitePlan, effectiveMode } from "@/lib/sitePlan";
import type { LayoutConfigState, Orientation } from "@/lib/store";
import { InfoTip } from "@/components/ui/info-tip";

/** Clear space below this makes cleaning and maintenance difficult. */
const ACCESS_GAP_M = 0.5;

const GOAL_HELP: Record<PitchGoal, string> = {
  limit: "Tightest rows that keep the annual shading loss under your limit. A good default for most projects.",
  window: "Tightest rows with no shading from 9:00 to 15:00 solar time, all year.",
  energy: "Most energy from the whole site. Rows end up very tight and each panel yields less.",
};

const pct = (v: number) => (v > 0 && v < 0.1 ? "under 0.1%" : `${v.toFixed(1)}%`);

export function PitchOptimizer({
  config,
  orient,
  latDeg,
  onChange,
  siteDrawn,
}: {
  config: LayoutConfigState;
  orient: Orientation;
  latDeg: number;
  onChange: (partial: Partial<LayoutConfigState>) => void;
  siteDrawn: boolean;
}) {
  const { tilt, azimuth, tracking, rooftop, fpv } = orient;
  const { pitchGoal, shadeLimitPct } = config;

  const result = useMemo(() => {
    const o = { tilt, azimuth, tracking, rooftop, fpv };
    const row = rowLayout(config, o);
    if (!row) return null;
    const year = shadeYear(row, latDeg);
    const best = optimizePitch(row, year, latDeg, pitchGoal, shadeLimitPct);
    return {
      row,
      best,
      currentLoss: shadingLossPct(row, year, row.pitchM),
      panels: siteDrawn ? (computeSitePlan({ ...config, pitchM: best.pitchM, orient: o })?.modules ?? 0) : null,
    };
  }, [config, tilt, azimuth, tracking, rooftop, fpv, latDeg, pitchGoal, shadeLimitPct, siteDrawn]);

  if (!result) {
    const reason =
      effectiveMode(config.mode, config.roofType, orient) === "ew"
        ? "E-W pairs"
        : tracking === 2
          ? "dual-axis trackers"
          : null;
    return reason ? (
      <p className="text-xs text-ink-600">Row shading is not estimated for {reason}, and the yield does not include it.</p>
    ) : null;
  }

  const { row, best, currentLoss, panels } = result;
  const gap = best.pitchM - row.depthM;
  const applied = Math.abs(config.pitchM - best.pitchM) < 0.005;

  return (
    <div className="space-y-3 border border-dashed border-paper-200 p-3">
      <p className="text-xs text-ink-600">
        Shading loss at {row.pitchM.toFixed(2)} m pitch: <strong>{pct(currentLoss)}</strong> per year (clear-sky
        estimate). <InfoTip id="shadingLoss" />{" "}
        {siteDrawn
          ? "Calculated yields include row shading."
          : "Single point yields do not include row shading."}
      </p>
      <Choice
        label="Find optimal row pitch"
        info="optimalPitch"
        value={pitchGoal}
        onChange={(goal) => onChange({ pitchGoal: goal })}
        options={[
          { key: "limit", label: "Shading limit" },
          { key: "window", label: "Shade-free 9–15 h" },
          { key: "energy", label: "Most site energy" },
        ]}
      />
      <p className="text-xs text-ink-600">
        {GOAL_HELP[pitchGoal]}
        {pitchGoal === "limit" && row.tracker && " Trackers need much wider rows, so 3–5% is a more realistic limit."}
      </p>
      {pitchGoal === "limit" && (
        <div className="max-w-48">
          <NumberInput
            label="Shading loss limit (%)"
            info="shadeLimit"
            min={MIN_SHADE_LIMIT_PCT}
            max={20}
            step="0.1"
            value={shadeLimitPct}
            onChange={(v) => onChange({ shadeLimitPct: v })}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-600">
        <span>
          Suggested: <strong>{best.pitchM.toFixed(2)} m</strong> pitch · <strong>{pct(best.lossPct)}</strong> loss
          {panels !== null && (
            <>
              {" "}
              · <strong>{panels.toLocaleString("en-US")}</strong> panels
            </>
          )}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={applied}
          onClick={() => onChange({ pitchM: best.pitchM })}
        >
          {applied ? "Applied" : "Apply ↗"}
        </Button>
      </div>
      {best.limited && (
        <p className="text-xs text-ink-600">
          {pitchGoal === "window"
            ? "The winter sun is very low here, so some shading remains between 9:00 and 15:00."
            : "The limit cannot be reached at this site, so this is the widest pitch checked."}
        </p>
      )}
      {gap < ACCESS_GAP_M && (
        <p className="text-xs text-ink-600">
          This leaves {gap.toFixed(2)} m clear between rows. Allow about {ACCESS_GAP_M} m or more if people need to walk
          there.
        </p>
      )}
    </div>
  );
}
