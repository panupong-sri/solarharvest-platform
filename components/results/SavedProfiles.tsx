"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { ProfileComparisonChart } from "./ProfileComparisonChart";
import {
  listSimProfiles,
  saveSimProfile,
  deleteSimProfile,
  clearSimProfiles,
  StorageError,
} from "@/lib/localProfiles";
import type { CalculateResponse } from "@/lib/types";
import type { SimProfile } from "@/lib/types";

/** Named-scenario save/compare, ported from pv-calculator.html's
 * saveProfile/renderProfilesList/compareSelected (~5861-5922). */
export function SavedProfiles({
  currentResult,
  currentParams,
}: {
  currentResult: CalculateResponse | null;
  currentParams: Record<string, unknown>;
}) {
  const [profiles, setProfiles] = useState<SimProfile[]>([]);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    listSimProfiles()
      .then(setProfiles)
      .catch(() => setProfiles([]));
  }, []);

  async function handleSave() {
    if (!currentResult || !name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveSimProfile({
        name: name.trim(),
        savedAt: new Date().toLocaleDateString(),
        monthly_kwh: currentResult.outputs.monthly.fixed.map((m) => Number(m.E_m.toFixed(1))),
        annual_kwh: currentResult.outputs.totals.fixed.E_y,
        params: currentParams,
        hourly_profiles: currentResult.hourly_profiles,
      });
      setProfiles((prev) => [...prev, saved]);
      setName("");
    } catch (e) {
      setError(e instanceof StorageError ? e.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    try {
      await deleteSimProfile(id);
    } catch {
      // best-effort — local state already updated
    }
  }

  async function handleClearAll() {
    setProfiles([]);
    setSelected(new Set());
    setShowCompare(false);
    try {
      await clearSimProfiles();
    } catch {
      // best-effort
    }
  }

  function toggleSelected(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const compareDatasets = profiles
    .filter((p) => selected.has(p.id))
    .map((p) => ({ name: p.name, monthlyKwh: p.monthly_kwh }));

  return (
    <div className="space-y-4">
      {currentResult && (
        <AnnotatedCard accent="blueprint" className="space-y-3">
          <AnnotationLabel>Save as profile</AnnotationLabel>
          <div className="flex gap-2">
            <Input
              placeholder="e.g. Bangkok 5kWp South…"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSave()}
            />
            <Button type="button" variant="outline" disabled={!name.trim() || saving} onClick={handleSave}>
              {saving ? "Saving…" : "Save profile"}
            </Button>
          </div>
          {error && <p className="text-xs text-negative">{error}</p>}
        </AnnotatedCard>
      )}

      {profiles.length > 0 && (
        <AnnotatedCard accent="blueprint" className="space-y-3">
          <AnnotationLabel>Saved profiles</AnnotationLabel>
          <div className="space-y-1.5">
            {profiles.map((p) => (
              <div key={p.id} className="flex items-center gap-2 border border-paper-200 p-2">
                <Checkbox checked={selected.has(p.id)} onCheckedChange={() => toggleSelected(p.id)} />
                <div className="flex-1 text-xs">
                  <div className="font-medium text-ink-900">{p.name}</div>
                  <div className="text-ink-500">
                    {typeof p.params.peakpower === "number" ? `${p.params.peakpower} kWp · ` : ""}
                    {p.annual_kwh.toLocaleString()} kWh/yr · {p.savedAt}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="text-ink-400 hover:text-negative"
                  aria-label={`Delete ${p.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selected.size === 0}
              onClick={() => setShowCompare(true)}
            >
              Compare selected
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={handleClearAll}>
              Clear all
            </Button>
          </div>
        </AnnotatedCard>
      )}

      {showCompare && compareDatasets.length > 0 && <ProfileComparisonChart datasets={compareDatasets} />}
    </div>
  );
}
