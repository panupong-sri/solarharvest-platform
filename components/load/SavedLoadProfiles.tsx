"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import {
  listLoadProfiles,
  saveLoadProfile,
  deleteLoadProfile,
  StorageError,
} from "@/lib/localProfiles";
import type { LPProfile } from "@/lib/types";
import type { LoadProfileState } from "@/lib/store";

/** Named-scenario save/load for the Load Profile tab, ported from
 * pv-calculator.html's saveLoadProfile/renderSavedProfiles/loadLPProfile
 * (~6207-6278). Loading a saved profile restores its hourly + monthly
 * shape only (the only fields saved) into "hourly" mode. */
export function SavedLoadProfiles({
  current,
  onLoad,
}: {
  current: LoadProfileState;
  onLoad: (partial: Partial<LoadProfileState>) => void;
}) {
  const [profiles, setProfiles] = useState<LPProfile[]>([]);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reload() {
    listLoadProfiles()
      .then(setProfiles)
      .catch(() => setProfiles([]));
  }
  useEffect(reload, []);

  async function handleSave() {
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveLoadProfile({
        id: Date.now().toString(),
        name: name.trim(),
        savedAt: new Date().toLocaleDateString(),
        hourly: current.hourly,
        monthly: current.monthly,
      });
      setProfiles((prev) => [saved, ...prev]);
      setName("");
    } catch (e) {
      setError(e instanceof StorageError ? e.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    try {
      await deleteLoadProfile(id);
    } catch {
      // best-effort
    }
  }

  function handleLoad(p: LPProfile) {
    onLoad({ mode: "hourly", hourly: p.hourly, monthly: p.monthly });
    setName(`${p.name} (copy)`);
  }

  const dailyKwh = (h: number[]) => h.reduce((a, v) => a + v, 0).toFixed(2);

  return (
    <AnnotatedCard accent="blueprint" className="space-y-3">
      <AnnotationLabel>Saved load profiles</AnnotationLabel>
      <div className="flex gap-2">
        <Input
          placeholder="e.g. Office A weekday…"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSave()}
        />
        <Button type="button" variant="outline" disabled={!name.trim() || saving} onClick={handleSave}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
      </div>
      {error && <p className="text-xs text-negative">{error}</p>}

      {profiles.length === 0 ? (
        <p className="text-xs text-ink-400">No saved profiles yet.</p>
      ) : (
        <div className="space-y-1.5">
          {profiles.map((p) => (
            <div key={p.id} className="flex items-center gap-2 border border-paper-200 p-2">
              <div className="flex-1 text-xs">
                <div className="font-medium text-ink-900">{p.name}</div>
                <div className="text-ink-500">
                  {dailyKwh(p.hourly)} kWh/day · saved {p.savedAt}
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => handleLoad(p)}>
                Edit
              </Button>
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
      )}
    </AnnotatedCard>
  );
}
