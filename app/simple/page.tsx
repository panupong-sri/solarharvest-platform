"use client";

import { useRef, useState } from "react";
import { SITE_HINT, SiteSelector } from "@/components/location/SiteSelector";
import {
  SYSTEM_CONFIG_FORM_ID,
  SYSTEM_CONFIG_TARGET,
  SystemConfigForm,
  type LiveConfig,
  type SystemConfigFormHandle,
} from "@/components/config/SystemConfigForm";
import { LandRequiredCard } from "@/components/layout/LandRequiredCard";
import { LayoutEstimationCard } from "@/components/layout/LayoutEstimationCard";
import { Layout3DPreview } from "@/components/layout/Layout3DPreview";
import { ResultsDashboard } from "@/components/results/ResultsDashboard";
import { SavedProfiles } from "@/components/results/SavedProfiles";
import { ExportButtons } from "@/components/export/ExportButtons";
import { SlowNotice } from "@/components/SlowNotice";
import { Button } from "@/components/ui/button";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { StepPlaceholder, StepSection } from "@/components/ui/step-section";
import { useSolarHarvestStore } from "@/lib/store";
import { getCalculate, ApiClientError } from "@/lib/apiClient";
import { exportSimpleResultsCsv } from "@/lib/csvExport";
import { exportSimpleExcel } from "@/lib/exportExcel";
import { NEEDS_POLYGON, makeLayoutSnapshot } from "@/lib/layoutSnapshot";
import { rowShadingParams } from "@/lib/rowShading";
import type { SystemConfig } from "@/lib/store";

export default function SimplePage() {
  const {
    location,
    siteMode,
    config,
    lastResult,
    lastLayout,
    layoutConfig,
    setConfig,
    setLastResult,
    setLayoutConfig,
  } = useSolarHarvestStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<LiveConfig | null>(null);
  const configFormRef = useRef<SystemConfigFormHandle>(null);

  const hasPolygon = siteMode === "polygon" && layoutConfig.points.length >= 3;

  async function handleSubmit(nextConfig: SystemConfig) {
    if (siteMode === "polygon" && !hasPolygon) {
      setError(NEEDS_POLYGON);
      return;
    }
    if (!location) {
      setError("Pick a location on the map first.");
      return;
    }
    setConfig(nextConfig);
    setError(null);
    setIsSubmitting(true);
    const snapshot = hasPolygon ? makeLayoutSnapshot(layoutConfig, nextConfig, location.lat) : null;
    const rows = hasPolygon ? rowShadingParams(layoutConfig, nextConfig) : undefined;
    try {
      const result = await getCalculate({ ...nextConfig, lat: location.lat, lon: location.lon, rows });
      setLastResult(result, snapshot);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Calculation failed. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const orient = live ?? config;

  const polygonMode = siteMode === "polygon";
  // The layout step in polygon mode and the land step in single point mode
  // both make five steps.
  const systemStep = polygonMode ? 3 : 2;

  return (
    <div className="space-y-12">
      <StepSection n={1} title="Choose the location" hint={SITE_HINT}>
        <SiteSelector />
      </StepSection>

      {polygonMode && (
        <StepSection
          n={2}
          title="Plan the panel layout"
          hint="See how many panels fit, adjust the spacing, then copy the capacity into your system. Tilt, azimuth and tracking come from Step 3."
        >
          {hasPolygon ? (
            <LayoutEstimationCard
              layoutConfig={layoutConfig}
              onChange={setLayoutConfig}
              orient={orient}
              latDeg={location?.lat ?? 15}
              currentKwp={orient.peakpower}
              onUseKwp={(kwp) => configFormRef.current?.setPeakPower(kwp)}
              capacityLabel="Peak power"
              configTarget={SYSTEM_CONFIG_TARGET}
            />
          ) : (
            <StepPlaceholder>Mark at least three corners of your site on the map in Step 1 to see the layout.</StepPlaceholder>
          )}
        </StepSection>
      )}

      <StepSection
        n={systemStep}
        title="Set up the system"
        hint="Choose how the panels are mounted and angled, then enter the system size and losses."
      >
        <SystemConfigForm
          ref={configFormRef}
          config={config}
          location={location}
          onLiveChange={setLive}
          onSubmit={handleSubmit}
        />
      </StepSection>

      <StepSection
        n={systemStep + 1}
        title="Calculate the yield"
        hint="Uses PVGIS satellite weather data for your location. Calculate again after any change above."
      >
        <div className="space-y-3">
          <Button
            type="submit"
            form={SYSTEM_CONFIG_FORM_ID}
            disabled={isSubmitting}
            className="w-full font-mono text-sm tracking-wide uppercase"
          >
            {isSubmitting ? "Calculating…" : "Calculate yield"}
          </Button>
          {isSubmitting && <SlowNotice />}
          {error && (
            <AnnotatedCard accent="blueprint" className="border-negative text-negative">
              {error}
            </AnnotatedCard>
          )}
        </div>
      </StepSection>

      {!polygonMode && (
        <StepSection
          n={4}
          title="Check the land required"
          hint="The site area this system needs. Open Adjust assumptions to match your panels and spacing."
        >
          {lastResult ? (
            <LandRequiredCard
              kwp={config.peakpower}
              layoutConfig={layoutConfig}
              onChange={setLayoutConfig}
              orient={orient}
              latDeg={location?.lat ?? 15}
              configTarget={SYSTEM_CONFIG_TARGET}
            />
          ) : (
            <StepPlaceholder>Calculate the yield in Step 3 to see the area.</StepPlaceholder>
          )}
        </StepSection>
      )}

      <StepSection
        n={5}
        title="Review the results"
        hint="Expected energy and efficiency. Save a result to compare designs, or export it."
      >
        {lastResult ? (
          <div className="space-y-4">
            <div className="flex justify-end">
              <ExportButtons
                onCsv={() =>
                  location &&
                  exportSimpleResultsCsv(lastResult, {
                    lat: location.lat,
                    lon: location.lon,
                    peakpower: config.peakpower,
                    tilt: config.tilt,
                    azimuth: config.azimuth,
                  })
                }
                onExcel={
                  location
                    ? () =>
                        exportSimpleExcel(lastResult, {
                          lat: location.lat,
                          lon: location.lon,
                          peakpower: config.peakpower,
                          tilt: config.tilt,
                          azimuth: config.azimuth,
                          tracking: config.tracking,
                        })
                    : undefined
                }
              />
            </div>
            {lastLayout && <Layout3DPreview snapshot={lastLayout} />}
            <ResultsDashboard data={lastResult} peakpower={config.peakpower} pvtech={config.pvtech} />
            <SavedProfiles
              currentResult={lastResult}
              currentParams={{
                peakpower: config.peakpower,
                loss: config.loss,
                pvtech: config.pvtech,
                tracking: config.tracking,
                azimuth: config.azimuth,
                tilt: config.tilt,
              }}
            />
          </div>
        ) : (
          <StepPlaceholder>Calculate the yield in Step {systemStep + 1} to see the results.</StepPlaceholder>
        )}
      </StepSection>
    </div>
  );
}
