"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { LP_PRESETS, LP_MONTH_NAMES, applyPreset, buildBlocksProfile } from "@/lib/battery";
import type { LoadProfileState } from "@/lib/store";
import { InfoTip } from "@/components/ui/info-tip";

const PRESET_LABELS: Record<string, string> = {
  residential: "Residential",
  office: "Office",
  industrial: "Industrial",
  flat: "Flat (constant)",
  daytime: "Daytime only",
};

export function LoadProfileEditor({
  profile,
  onChange,
}: {
  profile: LoadProfileState;
  onChange: (partial: Partial<LoadProfileState>) => void;
}) {
  const [fillValue, setFillValue] = useState("1.0");

  function setMode(mode: LoadProfileState["mode"]) {
    onChange({ mode });
    if (mode === "blocks") {
      onChange({ mode, hourly: buildBlocksProfile(profile.blocks) });
    }
  }

  function updatePreset(presetType: string, presetKwh: number) {
    onChange({ presetType, presetKwh, hourly: applyPreset(presetType, presetKwh) });
  }

  function updateBlocks(blocks: LoadProfileState["blocks"]) {
    onChange({ blocks, hourly: buildBlocksProfile(blocks) });
  }

  function updateHourly(h: number, value: number) {
    const hourly = [...profile.hourly];
    hourly[h] = value;
    onChange({ hourly });
  }

  function setAllHourly(value: number) {
    onChange({ hourly: Array(24).fill(value) });
  }

  return (
    <AnnotatedCard accent="blueprint" className="space-y-4">
      <AnnotationLabel info="loadBuilder">Load profile builder</AnnotationLabel>

      <Tabs value={profile.mode} onValueChange={(v) => setMode(v as LoadProfileState["mode"])}>
        <TabsList>
          <TabsTrigger value="preset">Preset</TabsTrigger>
          <TabsTrigger value="blocks">Time blocks</TabsTrigger>
          <TabsTrigger value="hourly">Hourly</TabsTrigger>
        </TabsList>

        <TabsContent value="preset" className="space-y-3 pt-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1 text-xs" info="loadShape">Shape</Label>
              <Select value={profile.presetType} onValueChange={(v) => updatePreset(v, profile.presetKwh)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(LP_PRESETS).map((k) => (
                    <SelectItem key={k} value={k}>
                      {PRESET_LABELS[k] ?? k}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1 text-xs" info="dailyTotal">Daily total (kWh)</Label>
              <Input
                type="number"
                value={profile.presetKwh}
                onChange={(e) => updatePreset(profile.presetType, Number(e.target.value))}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="blocks" className="space-y-3 pt-3">
          <p className="text-xs text-ink-600">
            Power used between set hours. <InfoTip id="timeBlocks" />
          </p>
          {profile.blocks.map((b, i) => (
            <div key={i} className="flex items-end gap-2 max-sm:*:min-w-0">
              <div>
                <Label className="mb-1 text-xs">Start (h)</Label>
                <Input
                  type="number"
                  min={0}
                  max={23}
                  value={b.start}
                  onChange={(e) => {
                    const blocks = [...profile.blocks];
                    blocks[i] = { ...b, start: Number(e.target.value) };
                    updateBlocks(blocks);
                  }}
                  className="w-20 max-sm:w-full"
                />
              </div>
              <div>
                <Label className="mb-1 text-xs">End (h)</Label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={b.end}
                  onChange={(e) => {
                    const blocks = [...profile.blocks];
                    blocks[i] = { ...b, end: Number(e.target.value) };
                    updateBlocks(blocks);
                  }}
                  className="w-20 max-sm:w-full"
                />
              </div>
              <div>
                <Label className="mb-1 text-xs">Power (kW)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={b.kw}
                  onChange={(e) => {
                    const blocks = [...profile.blocks];
                    blocks[i] = { ...b, kw: Number(e.target.value) };
                    updateBlocks(blocks);
                  }}
                  className="w-24 max-sm:w-full"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => updateBlocks(profile.blocks.filter((_, j) => j !== i))}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => updateBlocks([...profile.blocks, { start: 8, end: 18, kw: 1.0 }])}
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Add block
          </Button>
        </TabsContent>

        <TabsContent value="hourly" className="space-y-3 pt-3">
          <div className="flex items-end gap-2">
            <div>
              <Label className="mb-1 text-xs" info="hourlyLoad">Set all hours (kW)</Label>
              <Input
                type="number"
                step="0.05"
                value={fillValue}
                onChange={(e) => setFillValue(e.target.value)}
                className="w-28"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const v = Number(fillValue);
                if (!isNaN(v)) setAllHourly(v);
              }}
            >
              Apply to all 24h
            </Button>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {profile.hourly.map((v, h) => (
              <div key={h}>
                <Label className="mb-1 text-[10px]">{String(h).padStart(2, "0")}:00</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.05"
                  value={v}
                  onChange={(e) => updateHourly(h, Number(e.target.value))}
                  className="px-1.5 text-xs"
                />
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </AnnotatedCard>
  );
}

/** Monthly multipliers applied to the daily profile. */
export function SeasonalScaleEditor({
  profile,
  onChange,
}: {
  profile: LoadProfileState;
  onChange: (partial: Partial<LoadProfileState>) => void;
}) {
  return (
    <AnnotatedCard accent="blueprint" className="space-y-3">
      <AnnotationLabel info="seasonalScale">Seasonal scale factors</AnnotationLabel>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-12 pointer-coarse:sm:grid-cols-6 pointer-coarse:lg:grid-cols-12">
        {profile.monthly.map((v, i) => (
          <div key={i}>
            <Label className="mb-1 text-[10px]">{LP_MONTH_NAMES[i].slice(0, 3)}</Label>
            <Input
              type="number"
              min={0}
              step="0.05"
              value={v}
              onChange={(e) => {
                const monthly = [...profile.monthly];
                monthly[i] = Number(e.target.value);
                onChange({ monthly });
              }}
              className="px-1.5 text-xs"
            />
          </div>
        ))}
      </div>
    </AnnotatedCard>
  );
}
