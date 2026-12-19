import type { WikiArticle } from "./articles";
import { H3, P, WikiCallout, WikiLink, WikiRefTable } from "./WikiPrimitives";
import { STANDARD } from "@/lib/atlas/setups";
import { GAMMA } from "@/lib/atlas/engine";

export const ATLAS_ARTICLE: WikiArticle = {
  id: "w-atlas",
  title: "Inside the Solar Atlas",
  tagline: "A tour for comparing places and layouts, and how its numbers differ from your own design.",
  section: "Solar Atlas",
  content: (
    <>
      <P>
        The other tabs answer questions about one design. The <WikiLink to="/#atlas">Solar Atlas</WikiLink>{" "}
        compares places, layouts and types of plant. It has its own data and never reads or changes your design.
      </P>
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-600">
        <li>
          <WikiLink to="/#world">World</WikiLink>{" "}
          and <WikiLink to="/#thailand">Thailand</WikiLink>: maps of capacity factor and LCOE.
        </li>
        <li>
          <WikiLink to="/#sun-lab">Sun lab</WikiLink>: choose one of 19 places, then tilt, turn or track the panel and
          watch the year recalculate.
        </li>
        <li>
          <WikiLink to="/#arrangements">Arrangements</WikiLink>: fixed, East-West and tracking, per panel and per
          hectare.
        </li>
        <li>
          <WikiLink to="/#types">Types</WikiLink>: farm, floating and rooftop, and what cost does to the ranking.
        </li>
        <li>
          <WikiLink to="/#sources">Sources</WikiLink>: every data source, assumption and known limit.
        </li>
      </ul>
      <H3>How its model differs</H3>
      <WikiRefTable
        head={["", "Atlas", "Simple Cal and Advanced Cal"]}
        rows={[
          ["Data", "PVGIS 5.3 with ERA5 weather everywhere", "PVGIS 5.2"],
          ["Heat", `A fixed ${(GAMMA * 100).toFixed(1)}% of power per °C`, "PVGIS's own model on Simple Cal, full diode model on Advanced Cal"],
          ["System losses", `${STANDARD.loss}% for comparisons`, "Your setting on Simple Cal, simulated losses on Advanced Cal"],
          ["Shading between fixed rows", "Not counted", "Counted in Polygon mode"],
          ["Clock", "Standard time, no summer time", "Local time, with summer time"],
        ]}
      />
      <H3>Capacity factor and LCOE maps</H3>
      <P>
        The capacity factor map shows sunlight and climate alone. The{" "}
        <WikiLink to="w-lcoe">LCOE</WikiLink>{" "}
        map adds cost. With the same financing everywhere, it is the same picture reversed. Turn on country financing and
        it changes: places where borrowing is expensive can have strong sun and still costly power.
      </P>
      <P>
        Country financing adds 70% of a country&rsquo;s default spread and 30% of its equity risk premium to the discount
        rate. It is a simplified estimate, and real projects can borrow for more or less.
      </P>
      <WikiCallout variant="info">
        Use the Atlas to compare and to learn. For one real site, use Simple Cal or Advanced Cal, because a map cell can hide a
        valley, a coast or a city.
      </WikiCallout>
    </>
  ),
};
