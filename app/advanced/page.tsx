"use client";

import { useState } from "react";
import { SITE_HINT, SiteSelector } from "@/components/location/SiteSelector";
import { ProjectSetupCard } from "@/components/config/ProjectSetupCard";
import { MountingCard, MOUNTING_TARGET } from "@/components/config/MountingCard";
import { AdvancedSystemConfigCard } from "@/components/config/AdvancedSystemConfigCard";
import { EquipmentPicker } from "@/components/equipment/EquipmentPicker";
import { RecommendedEquipment, RECOMMENDED_ID } from "@/components/equipment/RecommendedEquipment";
import { StringDesigner } from "@/components/string-designer/StringDesigner";
import { AdvancedResultsDashboard } from "@/components/results/AdvancedResultsDashboard";
import { SavedAdvProfiles } from "@/components/results/SavedAdvProfiles";
import { LandRequiredCard } from "@/components/layout/LandRequiredCard";
import { LayoutEstimationCard } from "@/components/layout/LayoutEstimationCard";
import { SlowNotice } from "@/components/SlowNotice";
import { Button } from "@/components/ui/button";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { StepPlaceholder, StepSection } from "@/components/ui/step-section";
import { Layout3DPreview } from "@/components/layout/Layout3DPreview";
import { NEEDS_POLYGON, makeLayoutSnapshot } from "@/lib/layoutSnapshot";
import { rowShadingParams } from "@/lib/rowShading";
import { layoutPatchForModule } from "@/lib/landEstimate";
import { useSolarHarvestStore } from "@/lib/store";
import { getSimulate, getEquipmentSpecs, ApiClientError } from "@/lib/apiClient";
import { mpsBounds, vocCold, defaultMps, stringCount, autoInverterSizing } from "@/lib/stringDesign";
import { moduleSdm } from "@/lib/ivCurve";
import { getAdvisorRecommendation } from "@/lib/advisor";
import type { ModuleFilterSignal, InverterFilterSignal } from "@/lib/equipmentFilters";
import type { EquipmentKind, Recommendation, RecommendParams } from "@/lib/types";

/** A new inverter brings its own AC voltage and phases. */
const AUTO_AC = { acVolts: null, acPhases: null };

export default function AdvancedPage() {
  const {
    location,
    designer,
    setDesigner,
    advConfig,
    setAdvConfig,
    lastSimulateResult,
    lastSimulateLayout,
    siteMode,
    layoutConfig,
    setLayoutConfig,
    setLastSimulateResult,
  } = useSolarHarvestStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modFilterSignal, setModFilterSignal] = useState<ModuleFilterSignal | null>(null);
  const [invFilterSignal, setInvFilterSignal] = useState<InverterFilterSignal | null>(null);

  const [findKind, setFindKind] = useState<EquipmentKind>("inverter");

  const { module, inverter } = designer;

  // With only one component chosen, look for the other one.
  const recKind: EquipmentKind = module && inverter ? findKind : module ? "inverter" : "module";
  const rec = getAdvisorRecommendation(designer.targetKwp);
  const recParams: RecommendParams | null =
    rec && designer.targetDcAc > 0 && (module || inverter)
      ? {
          type: recKind,
          ...(recKind === "inverter"
            ? { module: module!, size_min: rec.tier.invKwMin * 1000, size_max: rec.tier.invKwMax * 1000 }
            : {
                inverter: inverter!,
                size_min: rec.tier.modWpMin,
                size_max: rec.tier.modWpMax,
                isc_max: rec.tier.modIscMax,
              }),
          target_kwp: designer.targetKwp,
          target_dcac: designer.targetDcAc,
          t_min: designer.tMinC,
          system_voltage: rec.tier.voltage,
          mppt_high_min: rec.mpptHighMin,
        }
      : null;

  const hasPolygon = siteMode === "polygon" && layoutConfig.points.length >= 3;

  function handleApplyAdvisorFilters() {
    const rec = getAdvisorRecommendation(designer.targetKwp);
    if (!rec) return;
    const nonce = Date.now();
    setModFilterSignal({
      stcMin: rec.tier.modWpMin,
      stcMax: rec.tier.modWpMax,
      iscMax: rec.tier.modIscMax,
      note: `Advisor: ${rec.tier.modWpMin}–${rec.tier.modWpMax} Wp · Isc ≤ ${rec.tier.modIscMax} A (click × to clear)`,
      nonce,
    });
    setInvFilterSignal({
      pacoMin: rec.tier.invKwMin * 1000,
      pacoMax: rec.tier.invKwMax * 1000,
      mpptHighMin: rec.mpptHighMin,
      note: `Advisor: Paco ${rec.tier.invKwMin}–${rec.tier.invKwMax} kW · MPPT top ≥ ${rec.mpptHighMin} V (click × to clear)`,
      nonce,
    });
    setDesigner({ targetDcAc: rec.dcacMid });
  }

  function handleFind(kind: EquipmentKind) {
    setFindKind(kind);
    document.getElementById(RECOMMENDED_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleUseRecommendation(pick: Recommendation) {
    const layout = { mps: pick.mps, strPerInv: pick.strings_per_inv, nInverters: pick.n_inverters };
    if (recKind === "inverter") {
      setDesigner({ inverter: await getEquipmentSpecs("inverter", pick.name), ...layout, ...AUTO_AC });
    } else {
      const specs = await getEquipmentSpecs("module", pick.name);
      setDesigner({ module: specs, ...layout });
      setLayoutConfig(layoutPatchForModule(specs, layoutConfig));
    }
  }

  async function handleSimulate() {
    if (siteMode === "polygon" && !hasPolygon) {
      setError(NEEDS_POLYGON);
      return;
    }
    if (!location) {
      setError("Pick a location above first.");
      return;
    }
    if (!module || !inverter) {
      setError("Select a module and an inverter first.");
      return;
    }

    const hasMppt = !!(inverter.Mppt_low_V && inverter.Mppt_high_V);
    const vocC = vocCold(module.Voc_V, module.beta_oc, designer.tMinC);
    const bounds = mpsBounds(vocC, inverter.Vdcmax_V, module.Vmp_V, inverter.Mppt_low_V, inverter.Mppt_high_V);
    const mps = designer.mps ?? defaultMps(bounds, hasMppt);
    const { totalStrings } = stringCount(designer.targetKwp, mps, module.Pmax_W);
    const sizing = autoInverterSizing(
      inverter.Paco_W,
      designer.targetDcAc,
      mps,
      module.Pmax_W,
      totalStrings,
      inverter.Idcmax_A,
      module.Isc_A,
    );
    const strPerInv = designer.strPerInv ?? sizing.strPerInv;
    const autoNInv = designer.strPerInv ? Math.ceil(totalStrings / designer.strPerInv) : sizing.nInv;
    const nInv = designer.nInverters ?? autoNInv;

    setError(null);
    setIsSubmitting(true);
    const snapshot = hasPolygon ? makeLayoutSnapshot(layoutConfig, advConfig, location.lat) : null;
    try {
      if (snapshot) {
        // The I-V curve needs diode values that older saved designs lack.
        let specs = module;
        if (!moduleSdm(module) && !module._custom) {
          try {
            specs = await getEquipmentSpecs("module", module.name);
          } catch {
            // Only the curve depends on these, so simulate anyway.
          }
        }
        snapshot.electrical = {
          module: specs,
          inverter,
          mps,
          strPerInv,
          nInv,
          acVolts: designer.acVolts,
          acPhases: designer.acPhases,
          fpvDt: advConfig.fpv ? advConfig.fpv_dt : 0,
        };
      }
      const result = await getSimulate({
        lat: location.lat,
        lon: location.lon,
        tilt: advConfig.tilt,
        azimuth: advConfig.azimuth,
        tracking: advConfig.rooftop ? 0 : advConfig.tracking,
        module: module.name,
        inverter: inverter.name,
        moduleJson: module._custom,
        inverterJson: inverter._custom,
        modules_per_string: mps,
        strings: strPerInv,
        n_inverters: nInv,
        fpv: advConfig.fpv,
        fpv_dt: advConfig.fpv_dt,
        rooftop: advConfig.rooftop,
        usehorizon: advConfig.usehorizon,
        rows: hasPolygon ? rowShadingParams(layoutConfig, advConfig) : undefined,
      });
      setLastSimulateResult(result, snapshot);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Simulation failed. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const polygonMode = siteMode === "polygon";
  // The layout step in polygon mode and the land step in single point mode
  // both make eight steps.
  const base = polygonMode ? 3 : 2;
  const runStep = base + 4;

  return (
    <div className="space-y-12">
      <StepSection n={1} title="Choose the location" hint={SITE_HINT}>
        <SiteSelector />
      </StepSection>

      {polygonMode && (
        <StepSection
          n={2}
          title="Plan the panel layout"
          hint="See how many panels fit, adjust the spacing, then copy the capacity into your target size. Tilt, azimuth and tracking come from Step 3."
        >
          {hasPolygon ? (
            <LayoutEstimationCard
              layoutConfig={layoutConfig}
              onChange={setLayoutConfig}
              orient={advConfig}
              latDeg={location?.lat ?? 15}
              currentKwp={designer.targetKwp}
              onUseKwp={(kwp) => setDesigner({ targetKwp: kwp, strPerInv: null, nInverters: null })}
              capacityLabel="Target size"
              configTarget={MOUNTING_TARGET}
            />
          ) : (
            <StepPlaceholder>Mark at least three corners of your site on the map in Step 1 to see the layout.</StepPlaceholder>
          )}
        </StepSection>
      )}

      <StepSection
        n={base}
        title="Set mounting and orientation"
        hint="Choose how the panels are installed and which way they face."
      >
        <MountingCard advConfig={advConfig} onAdvConfigChange={setAdvConfig} latDeg={location?.lat ?? 15} />
      </StepSection>

      <StepSection
        n={base + 1}
        title="Set the system size"
        hint="Enter your target size to see typical equipment ratings, then apply them as search filters for the next step."
      >
        <ProjectSetupCard
          targetKwp={designer.targetKwp}
          onTargetKwpChange={(kwp) => setDesigner({ targetKwp: kwp })}
          onApplyFilters={handleApplyAdvisorFilters}
        />
      </StepSection>

      <StepSection
        n={base + 2}
        title="Choose the module and inverter"
        hint="Pick both from the database, or enter your own. After you pick one, matching options for the other appear below."
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <EquipmentPicker
            kind="module"
            label="PV Module"
            accent="solar"
            selected={module}
            filterSignal={modFilterSignal}
            onSelect={(specs) => {
              setDesigner({ module: specs as typeof module, mps: null, strPerInv: null, nInverters: null });
              if (specs.type === "module") setLayoutConfig(layoutPatchForModule(specs, layoutConfig));
            }}
          />
          <EquipmentPicker
            kind="inverter"
            label="Inverter"
            accent="blueprint"
            selected={inverter}
            filterSignal={invFilterSignal}
            onSelect={(specs) =>
              setDesigner({ inverter: specs as typeof inverter, mps: null, strPerInv: null, nInverters: null, ...AUTO_AC })
            }
          />
        </div>

        {recParams && (
          <RecommendedEquipment
            params={recParams}
            kind={recKind}
            onKindChange={setFindKind}
            canSwitch={!!(module && inverter)}
            selectedName={(recKind === "inverter" ? inverter : module)?.name}
            onUse={handleUseRecommendation}
          />
        )}
      </StepSection>

      <StepSection
        n={base + 3}
        title="Design the strings"
        hint="Check how many panels go on each string and inverter, then apply the design to the string configuration."
      >
        {module && inverter ? (
          <StringDesigner
            module={module}
            inverter={inverter}
            designer={designer}
            onChange={setDesigner}
            onFind={recParams ? handleFind : undefined}
          />
        ) : (
          <StepPlaceholder>
            Select a module and an inverter in Step {base + 2} to open the string designer.
          </StepPlaceholder>
        )}

        <AdvancedSystemConfigCard
          designer={designer}
          onDesignerChange={setDesigner}
          advConfig={advConfig}
          onAdvConfigChange={setAdvConfig}
        />
      </StepSection>

      <StepSection
        n={runStep}
        title="Run the simulation"
        hint="Simulates every hour of a typical year with the equipment you chose. Run it again after any change above."
      >
        <div className="space-y-3">
          <Button
            type="button"
            variant="solar"
            onClick={handleSimulate}
            disabled={isSubmitting}
            className="w-full font-mono text-sm tracking-wide uppercase max-sm:h-auto max-sm:py-2 max-sm:whitespace-normal"
          >
            {isSubmitting ? "Simulating…" : "⚡ Run Advanced Simulation (pvlib ModelChain)"}
          </Button>
          {isSubmitting && <SlowNotice afterMs={25000} />}
          <p className="text-xs text-ink-400">
            CEC module model + Sandia inverter model on PVGIS TMY weather. First run may take 15–20 s while loading CEC
            database.
          </p>
          {error && (
            <AnnotatedCard accent="blueprint" className="border-negative text-negative">
              {error}
            </AnnotatedCard>
          )}
        </div>
      </StepSection>

      {!polygonMode && (
        <StepSection
          n={7}
          title="Check the land required"
          hint="The site area this system needs. Open Adjust assumptions to match your spacing."
        >
          {lastSimulateResult ? (
            <LandRequiredCard
              kwp={lastSimulateResult.capacity_kwp}
              layoutConfig={layoutConfig}
              onChange={setLayoutConfig}
              orient={advConfig}
              latDeg={location?.lat ?? 15}
              configTarget={MOUNTING_TARGET}
            />
          ) : (
            <StepPlaceholder>Run the simulation in Step 6 to see the area.</StepPlaceholder>
          )}
        </StepSection>
      )}

      <StepSection
        n={8}
        title="Review the results"
        hint="Expected energy from this equipment. Save a result to compare designs."
      >
        {lastSimulateResult ? (
          <div className="space-y-4">
            {lastSimulateLayout && <Layout3DPreview snapshot={lastSimulateLayout} expectElectrical />}
            <AdvancedResultsDashboard data={lastSimulateResult} />
            <SavedAdvProfiles
              currentResult={lastSimulateResult}
              moduleName={module?.name ?? "—"}
              inverterName={inverter?.name ?? "—"}
            />
          </div>
        ) : (
          <StepPlaceholder>Run the simulation in Step {runStep} to see the results.</StepPlaceholder>
        )}
      </StepSection>
    </div>
  );
}
