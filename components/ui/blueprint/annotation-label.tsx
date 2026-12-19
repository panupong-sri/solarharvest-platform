import type { ComponentProps } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";
import { cn } from "@/lib/utils";

/**
 * Small mono, uppercase, letter-spaced caption used near charts/maps/figures,
 * e.g. "FIG. 2 — MONTHLY YIELD" or "LAT 13.75 / LON 100.52".
 */
export function AnnotationLabel({
  className,
  info,
  children,
  ...props
}: ComponentProps<"span"> & {
  /** Adds an (i) icon after the caption. */
  info?: DefinitionId;
}) {
  return (
    <span
      className={cn(
        "inline-block font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase",
        className
      )}
      {...props}
    >
      {children}
      {info && <InfoTip id={info} className="ml-1.5" />}
    </span>
  );
}
