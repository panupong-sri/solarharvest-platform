import { useId } from "react";

/** Result charts that answer one question. */
export function ResultsGroup({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-4 border-t border-paper-200 pt-5">
      <div>
        <h3 id={id} className="font-heading text-base font-semibold text-ink-900">
          {title}
        </h3>
        <p className="text-sm text-ink-600">{hint}</p>
      </div>
      {children}
    </section>
  );
}
