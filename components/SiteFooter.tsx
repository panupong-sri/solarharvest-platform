import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Credits for every page. Terms and assumptions are in the Atlas's Sources section. */
export function SiteFooter({ dark = false }: { dark?: boolean }) {
  const link = cn("underline-offset-2", dark ? "text-haze-100 underline hover:text-white" : "text-blueprint-600 hover:underline");
  const out = { target: "_blank", rel: "noopener", className: link };
  const label = (text: string) => (
    <span className={cn("mr-2 font-mono text-[11px] tracking-wide uppercase", dark ? "text-solar-300" : "text-ink-900")}>{text}</span>
  );
  const dot = <span aria-hidden className="max-lg:hidden">·</span>;
  const pair = (a: ReactNode, b: ReactNode) => (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span>{a}</span>
      {dot}
      <span>{b}</span>
    </p>
  );

  return (
    <footer className={cn("border-t pb-[env(safe-area-inset-bottom)]", dark ? "border-night-700 text-haze-300" : "border-paper-200 bg-paper-50 text-ink-600")}>
      <div className="mx-auto max-w-[1480px] space-y-3 px-4 py-8 text-sm leading-relaxed sm:px-6">
        <p>
          {label("Simulation engine")}
          <a href="https://pvlib-python.readthedocs.io/" {...out}>
            pvlib python
          </a>
          {" — "}
          Anderson, K., Hansen, C., Holmgren, W., Jensen, A., Mikofski, M., &amp; Driesse, A. (2023).{" "}
          <em>pvlib python: 2023 project update.</em>
          {" "}
          Journal of Open Source Software, 8(92), 5994.{" "}
          <a href="https://doi.org/10.21105/joss.05994" {...out}>
            doi:10.21105/joss.05994
          </a>
        </p>
        {pair(
          <>
            {label("Solar resource")}
            {"Data and calculations based on "}
            <a href="https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en" {...out}>
              PVGIS
            </a>
            {" – © European Union, Joint Research Centre"}
          </>,
          <>
            {label("Equipment database")}
            <a href="https://github.com/NREL/SAM" {...out}>
              CEC module and inverter lists, through SAM
            </a>
          </>,
        )}
        {pair(
          <>
            {label("Platform developer")}
            <a href="https://github.com/panupong-sri" {...out}>
              panupong-sri
            </a>
            {" — Open-source solar design tools · "}
            <a href="https://github.com/panupong-sri/solarharvest-platform" {...out}>
              View on GitHub
            </a>
          </>,
          <Link href="/#sources" className={link}>
            All sources and assumptions
          </Link>,
        )}
      </div>
    </footer>
  );
}
