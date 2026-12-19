"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { DefinitionId } from "@/lib/definitions";

/** The card that holds tilt, azimuth and tracking on the current tab. */
export type ConfigTarget = { id: string; label: string };

export function ConfigLink({ target }: { target: ConfigTarget }) {
  return (
    <button
      type="button"
      onClick={() => document.getElementById(target.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
      className="text-blueprint-600 underline underline-offset-2 hover:text-ink-900"
    >
      {target.label}
    </button>
  );
}

export function NumberInput({
  label,
  info,
  value,
  onChange,
  ...props
}: { label: string; info?: DefinitionId; value: number; onChange: (v: number) => void } & Omit<
  React.ComponentProps<typeof Input>,
  "value" | "onChange"
>) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id} info={info} className="mb-1 text-xs">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        min={0}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        {...props}
      />
    </div>
  );
}

export function Choice<T extends string>({
  label,
  info,
  options,
  value,
  onChange,
}: {
  label: string;
  info?: DefinitionId;
  options: { key: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <Label info={info} className="mb-1.5 text-xs">{label}</Label>
      <div className="flex gap-1.5">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            disabled={o.disabled}
            aria-pressed={value === o.key}
            onClick={() => onChange(o.key)}
            className={cn(
              "flex-1 border px-2 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-45",
              value === o.key ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
