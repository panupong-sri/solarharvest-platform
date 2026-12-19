"use client"

import * as React from "react"
import { Label as LabelPrimitive } from "radix-ui"

import { InfoTip } from "@/components/ui/info-tip"
import type { DefinitionId } from "@/lib/definitions"
import { cn } from "@/lib/utils"

function Label({
  className,
  info,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root> & {
  /** Adds an (i) icon beside the label. */
  info?: DefinitionId
}) {
  const label = (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
        info && "mb-0"
      )}
      {...props}
    />
  )
  if (!info) return label
  return (
    <div className={cn(className, "flex items-center gap-1.5")}>
      {label}
      <InfoTip id={info} />
    </div>
  )
}

export { Label }
