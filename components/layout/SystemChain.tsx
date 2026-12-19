import { ArrowRight } from "lucide-react";
import type { SystemChainItem } from "@/lib/electricalView";

/** Key to the numbered markers in the 3D view: module → string → inverter → grid. */
export function SystemChain({ items }: { items: SystemChainItem[] }) {
  return (
    <ol aria-label="System from module to grid" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
      {items.map((item, i) => (
        <li key={item.title} className="relative flex gap-2 border border-paper-200 p-2 text-xs text-ink-600">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-ink-900 font-mono text-[10px] font-semibold text-white">
            {i + 1}
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-ink-900">{item.title}</span>
            <span className="block">{item.rating}</span>
            <span className="block text-ink-500">{item.shown}</span>
          </span>
          {i < items.length - 1 && (
            <ArrowRight aria-hidden className="absolute top-1/2 -right-5 hidden size-4 -translate-y-1/2 text-ink-400 lg:block" />
          )}
        </li>
      ))}
    </ol>
  );
}
