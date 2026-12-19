"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Info } from "lucide-react";
import { Popover } from "radix-ui";
import { DEFINITIONS, type DefinitionId } from "@/lib/definitions";
import { cn } from "@/lib/utils";

/** Time to move the pointer from the icon to the text before it closes. */
const CLOSE_DELAY_MS = 150;

/** (i) button that explains a term. Opens on hover, and stays open after a
 * click, tap or key press. Place it beside a <label>, never inside one. */
export function InfoTip({ id, className }: { id: DefinitionId; className?: string }) {
  const { title, text } = DEFINITIONS[id];
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const textId = useId();

  useEffect(() => () => clearTimeout(timer.current), []);

  function close() {
    clearTimeout(timer.current);
    setOpen(false);
    setPinned(false);
  }

  function hoverIn(e: React.PointerEvent) {
    if (e.pointerType !== "mouse") return;
    clearTimeout(timer.current);
    setOpen(true);
  }

  function hoverOut(e: React.PointerEvent) {
    if (e.pointerType !== "mouse" || pinned) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(close, CLOSE_DELAY_MS);
  }

  return (
    <Popover.Root open={open} onOpenChange={(next) => !next && close()}>
      <Popover.Trigger asChild>
        <button
          type="button"
          data-info={id}
          aria-label={`About ${title}`}
          aria-describedby={open ? textId : undefined}
          onPointerEnter={hoverIn}
          onPointerLeave={hoverOut}
          onClick={(e) => {
            // Stops Radix from toggling, so a click keeps a hovered tip open.
            e.preventDefault();
            if (pinned) return close();
            clearTimeout(timer.current);
            setPinned(true);
            setOpen(true);
          }}
          className={cn(
            "relative inline-flex shrink-0 cursor-help items-center rounded-full align-middle text-ink-400 outline-none before:absolute before:-inset-1.5 pointer-coarse:before:-inset-3 hover:text-blueprint-600 focus-visible:ring-2 focus-visible:ring-blueprint-400 data-[state=open]:text-blueprint-600",
            className,
          )}
        >
          <Info aria-hidden className="size-3.5" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          sideOffset={6}
          collisionPadding={12}
          aria-label={title}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onPointerEnter={hoverIn}
          onPointerLeave={hoverOut}
          className="z-[1002] w-72 max-w-[calc(100vw-24px)] border border-paper-300 bg-card p-3 text-left font-sans text-xs leading-relaxed text-ink-600 shadow-draft outline-none"
        >
          <p className="mb-1 font-semibold text-ink-900">{title}</p>
          <p id={textId}>{text}</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
