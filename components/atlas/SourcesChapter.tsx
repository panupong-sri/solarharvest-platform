import type { ReactNode } from "react";
import { COVER, COVER_LIMITS, EXTRA_COST, PANEL_DENSITY } from "@/lib/atlas/compare";
import { GAMMA, TRACKER_GCR, TRACKER_MAX_ANGLE } from "@/lib/atlas/engine";
import { defaultCosts, DEGRADATION, OM_GROWTH } from "@/lib/atlas/lcoe";
import { TYPE_YIELD } from "@/lib/atlas/maps";
import { EW_TILT, STANDARD } from "@/lib/atlas/setups";
import type { SiteIndex } from "@/lib/atlas/useSite";
import { cn } from "@/lib/utils";
import { ChapterIntro } from "./ui";

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="text-haze-100 underline underline-offset-2 hover:text-white">
      {children}
    </a>
  );
}

const pct = (v: number, digits = 0) => `${(v * 100).toFixed(digits)}%`;
const signed = (v: number) => `${v < 0 ? "−" : "+"}${Math.abs(v)}%`;
const each = (f: (type: "farm" | "floating" | "rooftop") => string) => `${f("farm")} farm, ${f("floating")} floating, ${f("rooftop")} rooftop`;

type Source = { name: string; href: string; used: ReactNode; changed: ReactNode; terms: ReactNode };

const sources = (index: SiteIndex | null): Source[] => [
  {
    name: "PVGIS 5.3, European Commission JRC",
    href: "https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en",
    used: "Yearly output behind both maps, and hourly weather for the Sun lab places.",
    changed: `Reordered to local time, rounded, and direct sunlight recalculated. Coastal map cells borrow the nearest land value.${index ? ` Downloaded ${index.built}.` : ""}`,
    terms: (
      <>
        <Out href="https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/general-information/usage-conditions-data-protection_en">
          Free to use with credit
        </Out>
        . © European Union
      </>
    ),
  },
  {
    name: "ERA5, Copernicus Climate Change Service",
    href: "https://doi.org/10.24381/cds.adbb2d47",
    used: "The weather record inside PVGIS that every Atlas number starts from, 2005 to 2023.",
    changed: "Used only through PVGIS.",
    terms: <Out href="https://apps.ecmwf.int/datasets/licences/copernicus/">Free to use with credit</Out>,
  },
  {
    name: "pvlib python",
    href: "https://pvlib-python.readthedocs.io/",
    used: "Runs the Advanced Cal tab. The Sun lab uses its own faster version of the same models, tested against pvlib.",
    changed: "None.",
    terms: (
      <>
        BSD 3-Clause. Anderson et al. (2023), <Out href="https://doi.org/10.21105/joss.05994">JOSS 8(92), 5994</Out>
      </>
    ),
  },
  {
    name: "Country risk premiums, Aswath Damodaran, NYU Stern",
    href: "https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/ctryprem.html",
    used: "Country financing on the maps and in the cost charts. January 2026 edition.",
    changed: "Two of his figures are combined into one extra rate per country. Only that result is published here.",
    terms: <Out href="https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datahistory.html">Free to use, “no strings attached”</Out>,
  },
  {
    name: "IRENA (2023), The cost of financing for renewable power",
    href: "https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2023/May/IRENA_The_cost_of_financing_renewable_power_2023.pdf",
    used: "The method for turning country risk into a financing cost.",
    changed: "Simplified: no tax and no adjustment for how mature each market is.",
    terms: "Free to use with credit. © IRENA 2023",
  },
  {
    name: "Natural Earth",
    href: "https://www.naturalearthdata.com/",
    used: "Land, country and province outlines.",
    changed: "Simplified shapes, and several Thai province names corrected. Borders don't imply a position on any dispute.",
    terms: <Out href="https://www.naturalearthdata.com/about/terms-of-use/">Public domain</Out>,
  },
  {
    name: "CEC module and inverter lists, through SAM",
    href: "https://github.com/NREL/SAM",
    used: "Equipment choices on the Advanced Cal tab.",
    changed: "None.",
    terms: "BSD 3-Clause. © Alliance for Energy Innovation",
  },
  {
    name: "MapTiler satellite imagery",
    href: "https://www.maptiler.com/copyright/",
    used: "Background map on Simple Cal and Advanced Cal, where it is set up.",
    changed: "None.",
    terms: (
      <>
        <Out href="https://www.maptiler.com/terms/cloud/">Non-commercial use</Out>, including outlines traced over it. © MapTiler © OpenStreetMap contributors
      </>
    ),
  },
];

type Kind = "source" | "choice" | "estimate" | "adjustable";
type Row = [what: string, value: string, kind: Kind];
const KINDS: Record<Kind, { label: string; note: string; className: string }> = {
  source: { label: "From a source", note: "Taken from published data or a standard model.", className: "border-haze-400 text-haze-100" },
  choice: { label: "Our choice", note: "How we set up the comparison.", className: "border-night-600 text-haze-300" },
  estimate: { label: "Our estimate", note: "Our own judgement, not a market price or measurement.", className: "border-solar-500 text-solar-300" },
  adjustable: { label: "You can change it", note: "Our starting estimate, with a control on this page.", className: "border-solar-500 bg-solar-500 text-night-950" },
};

const GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: "Maps and weather",
    rows: [
      ["Weather period", "Average of 2005 to 2023 on the maps. A typical year, built from months of those years, for single places.", "source"],
      ["Grid", "One value per 1° cell for the world and per 0.25° for Thailand, at the middle of the cell.", "choice"],
      ["Panels", "Fixed, at the best tilt, facing the equator. Open ground, with no shadows from hills.", "choice"],
      ["System losses", `${STANDARD.loss}% on the maps and in comparisons between places. The Sun lab has a slider.`, "choice"],
      ["Floating and rooftop maps", `The farm map times ${TYPE_YIELD.floating} and ${TYPE_YIELD.rooftop}, the average difference across the 19 places.`, "estimate"],
      ["Heat loss map", "Calculated by PVGIS for an open solar farm, whichever type is chosen.", "source"],
      ["Capacity factor", "Measured against panel (DC) power, not inverter power.", "choice"],
    ],
  },
  {
    title: "Sun lab",
    rows: [
      ["Panel type", `Crystalline silicon, losing ${pct(GAMMA, 1)} of its power per °C above 25 °C.`, "source"],
      ["Cell temperature", "Sandia model (SAPM). Open rack for farm and floating, close to the surface for rooftop.", "source"],
      ["Sunlight on the panel", "Hay-Davies sky model, with reflection losses from the glass.", "source"],
      ["Cooling over water", `Air is ${STANDARD.cooling} °C cooler around floating panels.`, "adjustable"],
      ["Ground reflection", `${pct(STANDARD.albedo)} of sunlight.`, "adjustable"],
      ["Single-axis trackers", `Axis runs north-south, turns up to ${TRACKER_MAX_ANGLE}° and turns back to avoid shading the next row.`, "choice"],
      ["Clock", "Local standard time, without summer time.", "choice"],
    ],
  },
  {
    title: "Arrangements and land",
    rows: [
      ["Angles", `Fixed panels sit at their best angle. East-West pairs are tilted ${EW_TILT}°.`, "choice"],
      ["Fixed row spacing", `Clear of shade two hours either side of noon on the shortest day, covering ${pct(COVER_LIMITS[0])} to ${pct(COVER_LIMITS[1])} of the ground.`, "choice"],
      ["Ground covered, East-West and dual-axis", `${pct(COVER.ew)} and ${pct(COVER.dual)}.`, "adjustable"],
      ["Ground covered, single-axis", `${pct(TRACKER_GCR)}.`, "estimate"],
      ["Panel power", `${PANEL_DENSITY} W per m² of panel, about 22% efficient.`, "estimate"],
      ["Extra build cost against fixed", `East-West ${signed(EXTRA_COST.ew)}, single-axis ${signed(EXTRA_COST.single)}, dual-axis ${signed(EXTRA_COST.dual)}.`, "adjustable"],
    ],
  },
  {
    title: "Costs and LCOE",
    rows: [
      ["Build cost, large plants", `$ per watt: ${each((t) => defaultCosts(t).capex.toFixed(2))}.`, "adjustable"],
      ["Running cost, large plants", `$ per kWp a year: ${each((t) => defaultCosts(t).om.toFixed(1))}. Includes a land lease for farms and a water fee for floating. Adjustable on the maps.`, "adjustable"],
      ["Discount rate and lifetime", "6% and 25 years.", "adjustable"],
      ["Yearly changes", `Output falls ${pct(DEGRADATION, 1)} and running costs rise ${pct(OM_GROWTH, 1)} a year.`, "estimate"],
      ["Country financing", "Adds 70% of a country's default spread and 30% of its equity risk premium to the discount rate. Real projects can borrow for more or less.", "estimate"],
      ["Left out", "Tax, subsidies, buying land and grid upgrades.", "choice"],
    ],
  },
];

const LIMITS = [
  "ERA5 sees the weather in squares about 28 km wide, so a valley, coast or city can differ from what you'd measure there.",
  "There is no map data north of 72°. Cells that are mostly sea are less reliable.",
  "Output lost to shade between fixed rows isn't counted, so results per hectare are a little optimistic.",
  "Simple Cal and Advanced Cal use PVGIS 5.2, so their results differ slightly from the Atlas.",
];

export function SourcesChapter({ index }: { index: SiteIndex | null }) {
  return (
    <section aria-labelledby="sources" className="border-t border-night-700">
      <div className="mx-auto max-w-[1480px] px-4 py-10 sm:px-6">
        <ChapterIntro id="sources" title="Sources and assumptions">
          Where every number comes from, what we changed, and what we had to assume. The Atlas is for learning and comparing. It isn&apos;t
          investment or engineering advice.
        </ChapterIntro>

        <h3 className="mt-8 text-lg font-semibold text-haze-100">Data and models</h3>
        <table className="mt-3 block w-full border-t border-night-700 text-left text-xs leading-relaxed text-haze-300 lg:table">
          <thead className="hidden text-haze-400 lg:table-header-group">
            <tr>
              {["Source", "Used for", "What we changed", "Terms"].map((h) => (
                <th key={h} scope="col" className="py-2 pr-6 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block lg:table-row-group">
            {sources(index).map((s) => (
              <tr key={s.name} className="block border-b border-night-700 py-3 align-top lg:table-row lg:border-t lg:border-b-0">
                <th scope="row" className="block pb-1 text-[13px] font-medium lg:table-cell lg:w-1/4 lg:py-3 lg:pr-6">
                  <Out href={s.href}>{s.name}</Out>
                </th>
                <Cell label="Used for">{s.used}</Cell>
                <Cell label="What we changed">{s.changed}</Cell>
                <Cell label="Terms">{s.terms}</Cell>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h3 className="text-lg font-semibold text-haze-100">Assumptions</h3>
          <ul className="space-y-1.5 text-xs text-haze-400 sm:flex sm:flex-wrap sm:gap-x-6 sm:space-y-0 sm:gap-y-2">
            {Object.entries(KINDS).map(([k, { note }]) => (
              <li key={k} className="flex items-center gap-2">
                <Tag kind={k as Kind} /> {note}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {GROUPS.map((g) => (
            <section key={g.title} className="border border-night-700 bg-night-900 p-4 sm:p-5">
              <h4 className="text-[15px] font-semibold text-haze-100">{g.title}</h4>
              <dl className="mt-2 divide-y divide-night-700 text-xs leading-relaxed">
                {g.rows.map(([what, value, kind]) => (
                  <div key={what} className="grid grid-cols-1 gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[150px_minmax(0,1fr)_auto]">
                    <dt className="text-haze-100">{what}</dt>
                    <dd className="text-haze-300">{value}</dd>
                    <dd>
                      <Tag kind={kind} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-2">
          <div>
            <h3 className="text-lg font-semibold text-haze-100">Known limits</h3>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-xs leading-relaxed text-haze-300">
              {LIMITS.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-lg font-semibold text-haze-100">Notices</h3>
            <div className="mt-3 space-y-2 text-xs leading-relaxed text-haze-300">
              <p>
                Contains modified Copernicus Climate Change Service information 2026. Neither the European Commission nor ECMWF is responsible for
                any use that may be made of the Copernicus information or data it contains.
              </p>
              <p>None of the organisations named here endorses this site.</p>
              <p>
                SolarHarvest is open source under the MIT licence. <Out href="/licenses.txt">Licences of the software and typefaces it uses</Out>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <td className="block py-0.5 lg:table-cell lg:py-3 lg:pr-6">
      <span className="text-haze-400 lg:hidden">{label}: </span>
      {children}
    </td>
  );
}

function Tag({ kind }: { kind: Kind }) {
  return <span className={cn("inline-block border px-1.5 py-0.5 text-[11px] leading-none whitespace-nowrap", KINDS[kind].className)}>{KINDS[kind].label}</span>;
}
