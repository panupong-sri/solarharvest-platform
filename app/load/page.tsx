"use client";

import Link from "next/link";
import { LoadProfileEditor, SeasonalScaleEditor } from "@/components/load/LoadProfileEditor";
import { LoadChart } from "@/components/load/LoadChart";
import { SavedLoadProfiles } from "@/components/load/SavedLoadProfiles";
import { StepSection } from "@/components/ui/step-section";
import { useSolarHarvestStore } from "@/lib/store";

export default function LoadPage() {
  const { loadProfile, setLoadProfile } = useSolarHarvestStore();

  return (
    <div className="space-y-12">
      <StepSection
        n={1}
        title="Build the daily load profile"
        hint="Describe how much electricity you use at each hour of a typical day. Start from a preset if you are not sure."
      >
        <LoadProfileEditor profile={loadProfile} onChange={setLoadProfile} />
      </StepSection>

      <StepSection
        n={2}
        title="Adjust for the seasons (optional)"
        hint="Raise or lower your use in each month, for example for air conditioning in hot months."
      >
        <SeasonalScaleEditor profile={loadProfile} onChange={setLoadProfile} />
      </StepSection>

      <StepSection
        n={3}
        title="Check and save the profile"
        hint={
          <>
            Check that the shape and daily total look right. The current profile is used on the{" "}
            <Link href="/battery" className="text-blueprint-600 hover:underline">
              Battery
            </Link>{" "}
            and{" "}
            <Link href="/financial" className="text-blueprint-600 hover:underline">
              Financial
            </Link>{" "}
            tabs. Save it by name to reuse it later.
          </>
        }
      >
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <LoadChart hourly={loadProfile.hourly} />
          <SavedLoadProfiles current={loadProfile} onLoad={setLoadProfile} />
        </div>
      </StepSection>
    </div>
  );
}
