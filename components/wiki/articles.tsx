import type { ReactNode } from "react";
import { WikiFormula } from "./WikiFormula";
import { H3, P, WikiVars, WikiRefTable, WikiCallout, WikiLink } from "./WikiPrimitives";
import { ATLAS_ARTICLE } from "./atlasArticle";
import { EQUIPMENT_ARTICLES, LAND_OR_SIZE, RESULTS_CHARTS, SIMPLE_VS_ADVANCED, TRACKERS } from "./newArticles";
import { CAPEX_DEFS, capexPresetRates, type ScaleTier, type SystemType } from "@/lib/capex";
import { OPEX_DEFS, opexPresetRates } from "@/lib/opex";
import { SystemTypesFigure, WorkflowDiagram } from "./figures/gettingStarted";
import { HorizonFigure, IVCurveFigure, LossWaterfallFigure, ModelChainDiagram, P50P90Figure, SapmFigure, TempCoeffFigure } from "./figures/physics";
import { CoverageFigure, EwVsSouthFigure, RowSpacingFigure } from "./figures/layout";
import { BatterySweepFigure, SelfConsumptionFigure } from "./figures/storage";
import { CapexFigure, LcoeFigure, LcosFigure, NpvIrrFigure, PaybackFigure } from "./figures/finance";

export type WikiArticle = {
  id: string;
  title: string;
  tagline: string;
  section: string;
  content: ReactNode;
};

const COST_TYPES: SystemType[] = ["rooftop", "ground", "fpv"];
const SCALES: ScaleTier[] = ["small", "medium", "large"];

const span = (values: number[], show: (v: number) => string, unit: string) => {
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  return `${show(lo)}${hi > lo ? `–${show(hi).replace("$", "")}` : ""}${unit}`;
};

/** Starting rate of a cost item across the scale tiers, read from the
 * estimator so this page can't drift from it. */
const capexSpan = (type: SystemType, id: string) =>
  CAPEX_DEFS[type].presets[id]
    ? span(CAPEX_DEFS[type].presets[id], (v) => (id.endsWith("_pct") ? `${v}` : `$${v.toFixed(2)}`), id.endsWith("_pct") ? "%" : "")
    : "—";

const CAPEX_ROWS = [
  ["PV modules", "modules"],
  ["Inverters", "inverter"],
  ["Racking", "racking"],
  ["Floating platform", "pontoon"],
  ["Anchoring and mooring", "anchor"],
  ["Installation and labour", "labour"],
  ["Engineering and commissioning", "epc_pct"],
  ["Contingency", "cont_pct"],
].map(([label, id]) => [label, ...COST_TYPES.map((t) => capexSpan(t, id))]);

const sumRates = (rates: Record<string, number>) => Object.values(rates).reduce((a, v) => a + v, 0);
const COST_TOTALS = [
  [
    "Build cost, $/Wp",
    ...COST_TYPES.map((t) =>
      span(
        SCALES.map((s) => {
          const { epc_pct, cont_pct, ...items } = capexPresetRates(t, s);
          return sumRates(items) * (1 + epc_pct / 100) * (1 + cont_pct / 100);
        }),
        (v) => `$${v.toFixed(2)}`,
        "",
      ),
    ),
  ],
  ["Running cost, $/kWp a year", ...COST_TYPES.map((t) => span(SCALES.map((s) => sumRates(opexPresetRates(t, s))), (v) => `$${v.toFixed(1)}`, ""))],
];
const OPEX_ITEMS = new Set(COST_TYPES.flatMap((t) => OPEX_DEFS[t].rows.map((row) => row.id))).size;

export const WIKI_ARTICLES: WikiArticle[] = [
  {
    id: "w-how-to-use",
    title: "How to Use This Tool",
    tagline: "The design workflow, and what each tab is for.",
    section: "Getting Started",
    content: (
      <>
        <p className="text-sm text-ink-600">
          SolarHarvest is organized as a left-to-right design workflow — each tab builds on the ones
          before it. You don&rsquo;t have to use every tab; the Simple Cal tab alone gives a full annual
          generation estimate from just a location and a system size. Every input and result has an (i) icon
          with a short definition, and this wiki explains the ideas behind them.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Suggested order</h3>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-600">
          <li>
            <strong className="text-ink-900">Atlas</strong>{" "}— the starting page. Compare places, layouts and types of
            plant to get a feel for solar. It doesn&rsquo;t use your design. See{" "}
            <WikiLink to="w-atlas">Inside the Solar Atlas</WikiLink>.
          </li>
          <li>
            <strong className="text-ink-900">Simple Cal</strong> — if you know your land, trace a polygon to
            see how much capacity fits. If you know your system size, choose a single point and see the area
            it needs. Set tilt/azimuth/tracking, then get an annual kWh estimate from PVGIS. See{" "}
            <WikiLink to="w-land-or-size">Start from Land or from Size</WikiLink>.
          </li>
          <li>
            <strong className="text-ink-900">Advanced Cal</strong> — swap in a real module + inverter from the
            CEC database (or fit your own from a datasheet). The app suggests matching equipment, checks the{" "}
            <WikiLink to="w-string-design">string voltages</WikiLink>, then simulates every hour of a typical year
            and shows where energy is lost.
          </li>
          <li>
            <strong className="text-ink-900">Load</strong> — build an hourly electricity consumption
            shape, either from a preset, time blocks, or hour-by-hour entry.
          </li>
          <li>
            <strong className="text-ink-900">Battery</strong> — size a battery against your generation and
            load shapes; the app tries many sizes and recommends the point where extra capacity stops paying its way.
          </li>
          <li>
            <strong className="text-ink-900">Financial</strong> — turn any of the above into NPV, IRR,
            payback, and LCOE, with editable CAPEX/OPEX estimators.
          </li>
        </ol>
        <WorkflowDiagram />
        <WikiRefTable
          head={["Tab", "Input", "Output"]}
          rows={[
            ["Atlas", "A place, solar type and angle", "Maps and charts for comparing"],
            ["Simple Cal", "Point or polygon, tilt/azimuth, kWp", "Annual kWh, P50/P90, every hour of a year, panel layout or land required"],
            ["Advanced Cal", "Real module + inverter, string design", "Simulated kWh, loss chart, clipping, wiring and live I-V curve"],
            ["Load", "Consumption shape", "24h load profile"],
            ["Battery", "Chemistry, cost, sizing bounds", "Recommended kWh, payback, LCOS"],
            ["Financial", "CAPEX/OPEX, tariffs", "NPV, IRR, LCOE, payback"],
          ]}
        />
      </>
    ),
  },
  LAND_OR_SIZE,
  {
    id: "w-system-types",
    title: "System Types",
    tagline: "Solar Farm, Rooftop, and Floating (FPV) each change how the system actually behaves.",
    section: "Getting Started",
    content: (
      <>
        <p className="text-sm text-ink-600">
          System Type isn&rsquo;t just a label — it changes the temperature model (and therefore the
          yield) and the CAPEX/OPEX line items used elsewhere in the tool.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Solar Farm (ground-mounted)</h3>
        <p className="text-sm text-ink-600">
          Open racking on the ground, well-ventilated. This is the baseline case — no temperature
          correction is applied on top of the physics model.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Rooftop (close-mounted)</h3>
        <p className="text-sm text-ink-600">
          Panels sit close to the roof, which restricts airflow underneath. In strong sun the cells can run
          10–15°C or more hotter than on an open rack. Averaged over the year the gap is smaller, because
          mornings, evenings and cloudy hours heat the panels less. Rooftop panels are always fixed, so
          tracking is not available.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Floating (FPV)</h3>
        <p className="text-sm text-ink-600">
          Panels float on water. The air there is cooler, so the cells run cooler and yield a little more:
          the opposite of a rooftop.
        </p>
        <H3>How each tab models it</H3>
        <WikiRefTable
          head={["", "Simple Cal", "Advanced Cal"]}
          rows={[
            ["Rooftop", "Yield reduced by your temperature penalty (3 °C to start) × the temperature coefficient", "Close-mount temperature model, every hour"],
            ["Floating", "Yield raised by your cooling effect (5 °C to start) × the temperature coefficient", "Air temperature lowered by your cooling offset (5 °C to start), every hour"],
          ]}
        />
        <SystemTypesFigure />
        <WikiCallout variant="info">
          Solar Farm, Rooftop, and Floating are mutually exclusive on the Simple Cal/Advanced Cal tabs — picking
          one clears the others, since a system can&rsquo;t be close-mounted and floating at once.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-data-sources",
    title: "Data Sources: PVGIS & TMY",
    tagline: "Where the weather and irradiance data actually comes from.",
    section: "Data Sources",
    content: (
      <>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">PVGIS</h3>
        <p className="text-sm text-ink-600">
          The Simple Cal tab calls the European Commission&rsquo;s{" "}
          <a href="https://re.jrc.ec.europa.eu/pvg_tools/en/" target="_blank" rel="noopener" className="text-blueprint-600 hover:underline">
            PVGIS
          </a>{" "}
          API, a free service from the European Commission. You choose 1 to 5 years of real weather, ending in
          2022, and PVGIS returns the output for every hour. Finding the optimal tilt and azimuth is a separate
          request, sent only when you click that button. Coverage is wide but not global, so a site outside it
          returns an error.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">TMY — Typical Meteorological Year</h3>
        <p className="text-sm text-ink-600">
          The Advanced Cal tab instead pulls a Typical Meteorological Year — a synthetic year built by
          selecting the most statistically representative month from each of several years of historical
          data, so extreme years don&rsquo;t skew the estimate. It says what a normal year looks like, not how much
          years differ.
        </p>
        <H3>Getting the timing right</H3>
        <P>
          PVGIS labels every row of the typical year on the hour, but its sunlight values belong to a moment a little
          later: half an hour later for ERA5 weather, about ten minutes for SARAH. The app moves each row to its true
          time. It also recalculates direct sunlight from the total and diffuse values, because the original can show
          impossible peaks at sunrise. Monthly totals use the site&rsquo;s local time.
        </P>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Accuracy &amp; uncertainty</h3>
        <p className="text-sm text-ink-600">
          Sunlight estimated from satellites and weather models differs from a ground measurement by several
          percent, mostly because of clouds. Weather also changes from year to year. That second part is what P50,
          P75 and P90 describe: the yearly energy expected to be reached in 50%, 75% or 90% of years.
        </p>
        <p className="mt-2 text-sm text-ink-600">
          The app ranks the years you chose, so P90 needs at least 2 years and is rough with 5 or fewer. Lenders
          normally ask for a longer record.
        </p>
        <P50P90Figure />
        <WikiCallout variant="info">
          The Atlas uses a newer PVGIS version and lists all its sources, terms and assumptions in its{" "}
          <WikiLink to="/#sources">Sources chapter</WikiLink>.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-panel-efficiency",
    title: "Panel Efficiency & Temperature",
    tagline: "How temperature reduces PV output, and how different technologies compare.",
    section: "Physics",
    content: (
      <>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Panel efficiency</h3>
        <WikiFormula tex="\eta = \frac{P_\text{STC}}{G_\text{STC} \cdot A}" />
        <WikiVars
          items={[
            { symbol: "P_\\text{STC}", desc: "rated power (W)" },
            { symbol: "G_\\text{STC} = 1000\\,\\text{W/m}^2", desc: "standard test irradiance" },
            { symbol: "A", desc: "panel area (m²)" },
          ]}
        />
        <p className="text-sm text-ink-600">
          Typical efficiencies: monocrystalline Si 20–24%, polycrystalline Si 15–18%, CdTe thin-film
          18–22%, PERC/TOPCon 22–25%, HJT 24–26%.
        </p>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Temperature coefficient</h3>
        <p className="text-sm text-ink-600">
          All silicon-based panels lose power as temperature rises. The power temperature coefficient
          γ<sub>P</sub> (typically −0.3 to −0.5 %/°C) describes this:
        </p>
        <WikiFormula tex="P(T_c) = P_\text{STC} \cdot \left[1 + \frac{\gamma_P}{100}(T_c - 25)\right]" />
        <WikiRefTable
          head={["Technology", "γP (%/°C)", "Notes"]}
          rows={[
            ["Crystalline Si (mono/poly)", "−0.40", "Most common panels"],
            ["CIS / CIGS", "−0.38", "Lower coefficient than Si"],
            ["CdTe", "−0.30", "Best temperature performance"],
            ["Amorphous Si", "−0.20", "Low efficiency. Not an option in the app"],
          ]}
        />
        <TempCoeffFigure />

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Cell temperature (SAPM model)</h3>
        <p className="text-sm text-ink-600">
          Cell temperature depends on ambient temperature, wind speed, and irradiance. The Sandia Array
          Performance Model gives:
        </p>
        <WikiFormula tex="T_\text{module} = G_\text{POA} \cdot e^{a + b \cdot v_w} + T_\text{amb}" />
        <WikiFormula tex="T_c = T_\text{module} + \frac{G_\text{POA}}{1000} \cdot \Delta T" />
        <WikiRefTable
          head={["Mount type", "a", "b", "ΔT", "Used for"]}
          rows={[
            ["open_rack_glass_glass", "−3.47", "−0.0594", "3", "Ground-mount and floating"],
            ["close_mount_glass_glass", "−2.98", "−0.0471", "1", "Rooftop (close-mount)"],
          ]}
        />
        <SapmFigure />
        <WikiCallout variant="warn">
          These hourly temperatures are used by Advanced Cal. Simple Cal applies one fixed temperature difference to the
          whole year instead, so the two tabs give different rooftop and floating results. See{" "}
          <WikiLink to="w-simple-vs-advanced">Simple Cal vs Advanced Cal</WikiLink>.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-modelchain",
    title: "What's a Single-Diode Model?",
    tagline: "The equation that turns sunlight, temperature, and a module datasheet into an actual I-V curve.",
    section: "Physics",
    content: (
      <>
        <p className="text-sm text-ink-600">
          A flat capacity-factor estimate assumes a module just multiplies irradiance by a fixed
          efficiency. The Advanced Cal tab goes further: it solves the physical equation that
          governs how a solar cell actually converts light to current and voltage, at every one of 8760
          hours in a year.
        </p>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">The single-diode equation</h3>
        <WikiFormula
          tex="I = I_L - I_0\left(\exp\frac{V+I R_s}{a} - 1\right) - \frac{V+I R_s}{R_{sh}}"
          caption="Solved numerically at the maximum power point, where dP/dV = 0, to find Imp and Vmp."
        />
        <WikiVars
          items={[
            { symbol: "I_L", desc: "photo-generated current — scales with irradiance" },
            { symbol: "I_0", desc: "dark saturation current — rises exponentially with cell temperature" },
            { symbol: "R_s,\\ R_{sh}", desc: "series and shunt resistance" },
            { symbol: "a", desc: "modified diode ideality factor" },
          ]}
        />
        <IVCurveFigure />

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Where temperature loss actually comes from</h3>
        <p className="text-sm text-ink-600">
          pvlib&rsquo;s <code className="rounded bg-paper-100 px-1 py-0.5 text-xs">calcparams_cec()</code> adjusts a
          module&rsquo;s STC-rated single-diode parameters to the current cell temperature via the
          De Soto (2006) equations — most importantly:
        </p>
        <WikiFormula
          tex="I_0(T_c) = I_{0,\text{ref}}\left(\frac{T_c+273.15}{298.15}\right)^{3} \exp\left[\frac{E_{g,\text{ref}}}{V_{th,\text{ref}}} - \frac{E_g(T_c)}{V_{th}(T_c)}\right]"
          caption="As Tc rises, I0 grows exponentially, Vmp falls, and power drops — not as a bolted-on derating factor, but as a direct consequence of the physics."
        />
        <WikiCallout variant="tip">
          On the Simple Cal tab, PVGIS works out heat losses with its own model, and the rooftop or floating
          adjustment is a single percentage on top. In Advanced Cal, heat loss comes out of the diode equation at
          each hour&rsquo;s cell temperature.
        </WikiCallout>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">The full chain</h3>
        <p className="text-sm text-ink-600">
          Typical-year weather → sun position → sunlight on the panel (Hay-Davies sky model) → reflection
          from the glass → cell temperature (SAPM) → diode parameters (CEC/De Soto) → DC power → AC power →
          summed over 8,760 hours. CEC inverters use the Sandia model. Custom inverters use the simpler PVWatts
          model. Row shading, in Polygon mode, is taken off the AC output at the end.
        </p>
        <ModelChainDiagram />
        <WikiCallout variant="info">
          Dual-axis trackers follow a shorter route: a simpler sky model that spreads diffuse light evenly, and no
          reflection loss. Treat small differences between dual-axis and other results with care.
        </WikiCallout>
        <P>
          To see this curve at work in your own design, read{" "}
          <WikiLink to="w-live-iv">Module to Grid: The Live I-V Curve</WikiLink>.
        </P>
      </>
    ),
  },
  SIMPLE_VS_ADVANCED,
  {
    id: "w-terrain-shading",
    title: "Terrain Horizon Shading",
    tagline: "Why the same panel can yield less behind a mountain, even in full 'sunshine'.",
    section: "Physics",
    content: (
      <>
        <p className="text-sm text-ink-600">
          Standard irradiance models assume a flat, unobstructed horizon. In hilly or mountainous
          terrain, the sun is physically blocked by surrounding elevation for part of the day —
          especially near sunrise/sunset in winter, when the sun sits lowest in the sky.
        </p>
        <p className="text-sm text-ink-600">
          When enabled, PVGIS builds a local horizon profile (elevation angle to the visible skyline, at
          several compass bearings around the site) from a digital elevation model, and zeroes out direct
          irradiance whenever the sun is below that profile.
        </p>
        <HorizonFigure />
        <WikiRefTable
          head={["Setting", "Effect"]}
          rows={[
            ["On (PVGIS)", "Realistic yield for hilly sites — recommended for anything but flat, open terrain"],
            ["Off", "Flat unobstructed horizon assumed — will overstate yield for shaded sites, but matches a simpler back-of-envelope estimate"],
          ]}
        />
        <WikiCallout variant="tip">
          The effect is largest at high latitudes and in valleys — a site with mountains to the south in
          the Northern Hemisphere can lose meaningful winter generation even with a perfectly-oriented,
          unshaded panel. This covers hills and mountains only, not trees, buildings or shading between rows.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-row-spacing",
    title: "Row Spacing & Shading",
    tagline: "Why rows can't be packed arbitrarily close — the geometry behind the row pitch in Polygon mode.",
    section: "Layout & Geometry",
    content: (
      <>
        <p className="text-sm text-ink-600">
          Tilted panel rows cast shadows on the row behind them. Pack rows too tightly and the front of
          each row shades the next one when the sun is low. Row pitch is the distance from one row to the
          same point on the next. No practical pitch removes shading completely, because shadows become
          endless at sunrise and sunset. The question is how much to accept.
        </p>
        <WikiFormula
          tex="\text{pitch} = h\cos\theta + \frac{h\sin\theta}{\tan\gamma}"
          caption="h — panel height along the slope; θ — tilt angle; γ — sun angle that must stay clear, measured in the cross-section of the rows."
        />
        <WikiVars
          items={[
            { symbol: "\\gamma", desc: "the lowest sun angle between 9:00 and 15:00 solar time over the year, usually at 9:00 on the winter solstice, with a floor of 5° at high latitudes. Using the noon sun instead leaves rows shading each other every winter morning and afternoon" },
          ]}
        />
        <RowSpacingFigure />
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Choosing a pitch</h3>
        <WikiRefTable
          head={["Optimizer goal", "What it finds", "Good for"]}
          rows={[
            ["Shading limit", "The tightest pitch that keeps annual shading loss under your limit (1% to start)", "Most projects"],
            ["Shade-free 9–15 h", "The tightest pitch with no shading from 9:00 to 15:00 solar time", "Design briefs that ask for a shade-free window"],
            ["Most site energy", "The pitch with the highest energy per m² of ground, even if each panel yields less", "Small sites where panels are cheap"],
          ]}
        />
        <p className="text-sm text-ink-600">
          The search is called &ldquo;Find optimal row pitch&rdquo;. In Polygon mode it sits in the layout settings under
          the map. In Single point mode it is under &ldquo;Adjust assumptions&rdquo; with the area required. Nothing
          changes until you click Apply, and only Polygon mode subtracts row shading from the yield.
        </p>
        <p className="mt-2 text-sm text-ink-600">
          A thin shadow costs more than its area. It switches off a whole bypass-diode section: one half of a
          half-cut portrait panel, or one third of a landscape panel. Single-axis trackers are assumed to
          backtrack, so they lose only the light they turn away from. See{" "}
          <WikiLink to="w-trackers">Trackers &amp; Backtracking</WikiLink>.
        </p>
        <p className="text-sm text-ink-600">
          The optimizer uses a clear-sky year, so it responds instantly. The yield calculation applies the same
          geometry to real hourly weather and usually shows a lower loss, because clouds hide the sun. The gap
          is small in sunny climates and can reach about half in cloudy, high-latitude ones. Both count direct light only and treat every row as a long row with another in front, so small arrays lose less than shown. E-W pairs and dual-axis trackers are not covered.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Edge setback</h3>
        <p className="text-sm text-ink-600">
          A clearance strip kept clear around the site boundary for access roads, fencing, and
          maintenance — subtracted from the usable area before panels are placed.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Utilization</h3>
        <p className="text-sm text-ink-600">
          The share of available panel positions actually used, called Utilization in the app. It starts at 85%, which
          leaves 15% free for walkways, inverters and other equipment.
        </p>
        <WikiCallout variant="tip">
          Leave at least about 0.5 m of clear space between rows for cleaning and maintenance, even if shading
          allows less.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-ew-layout",
    title: "E-W Pair Layout",
    tagline: "An alternative to south-facing rows for flat roofs and tight sites.",
    section: "Layout & Geometry",
    content: (
      <>
        <p className="text-sm text-ink-600">
          Instead of every row facing due south (or the optimal azimuth) with wide shadow-clearance
          pitch, East-West pair layouts tent two rows back-to-back — one facing east, one facing west —
          in tight rows running North-South. Because the pair&rsquo;s own ridge (not the neighbouring
          row) blocks each other&rsquo;s shadow only at its own base, pitch between pairs can be much tighter.
        </p>
        <WikiRefTable
          head={["", "Standard (south-facing)", "E-W pair"]}
          rows={[
            ["Row pitch", "Wide — shadow-limited", "Tight — ridge-limited"],
            ["Land utilization", "Lower GCR", "Higher GCR — more kWp per hectare"],
            ["Peak output", "Higher midday peak", "Flatter, broader daily curve"],
            ["Best for", "Ground-mount, unconstrained land", "Flat commercial/industrial roofs, land-constrained sites"],
          ]}
        />
        <EwVsSouthFigure />
        <WikiCallout variant="info">
          E-W layouts trade some annual energy yield (typically 3–8% less than an optimally-tilted
          south-facing array) for meaningfully more installed capacity per unit area — often a net win
          when roof or land area, not panel cost, is the binding constraint.
        </WikiCallout>
        <WikiCallout variant="warn">
          The app doesn&rsquo;t calculate row shading for E-W pairs, and the yield uses the single azimuth you entered,
          not two opposite faces. Treat the energy figure for an E-W layout as a rough guide.
        </WikiCallout>
      </>
    ),
  },
  TRACKERS,
  {
    id: "w-coverage-land",
    title: "Coverage & Land Intensity",
    tagline: "How densely a site is actually packed with panels.",
    section: "Layout & Geometry",
    content: (
      <>
        <WikiRefTable
          head={["Metric", "Formula", "Meaning"]}
          rows={[
            ["Ground coverage", "row depth ÷ row pitch, seen from above", "How tightly rows are packed. It ignores the edge setback"],
            ["Land intensity", "peak power ÷ whole site area (Wp/m²)", "How much capacity the land carries, after setback, gaps and utilization"],
            ["Utilization", "panels used ÷ positions that fit", "Space kept free for walkways and equipment"],
            ["Site coverage ratio (SCR)", "area inside the setback ÷ whole site area", "A general planning term. The app doesn't show it"],
          ]}
        />
        <P>
          Ground coverage ratio (GCR) is often defined slightly differently elsewhere, as panel length ÷ pitch without
          allowing for tilt. That gives a higher number for the same layout, so check the definition before comparing.
        </P>
        <P>
          A modern panel holds about 210 Wp per m² of its own surface. The whole site carries much less, because of row
          gaps, the setback and utilization. At 40% ground coverage, expect well under half of that.
        </P>
        <CoverageFigure />
        <P>
          To go from capacity to area instead, see{" "}
          <WikiLink to="w-land-or-size">Start from Land or from Size</WikiLink>.
        </P>
      </>
    ),
  },
  ...EQUIPMENT_ARTICLES,
  {
    id: "w-output-metrics",
    title: "Output Metrics Explained",
    tagline: "What the stat tiles on the results actually mean.",
    section: "Results",
    content: (
      <>
        <WikiRefTable
          head={["Metric", "Meaning", "Shown on"]}
          rows={[
            ["Annual generation", "AC energy expected in an average year, after the losses in the model", "Both"],
            ["Daily average", "Annual generation ÷ 365", "Both"],
            ["Specific yield", "kWh per kWp installed. Compares sites and designs of different sizes", "Both"],
            ["Irradiation", "Sunlight reaching each m² of panel in a year. It is not the sunlight on flat ground", "Both"],
            ["Energy density", "kWh per m² of panel surface. The area is estimated from peak power and a typical efficiency for the technology, and leaves out row gaps", "Simple Cal"],
            ["Performance ratio (PR)", "Annual generation ÷ (irradiation × peak power). The gap to 100% is the losses. 75–85% is common", "Both"],
            ["Fill factor", "A typical value for the technology, shown for reference. It isn't calculated from your design and doesn't affect the yield", "Simple Cal"],
            ["CO₂ offset", "Generation × 475 g of CO₂ per kWh, a world average. Your grid may be higher or lower", "Simple Cal"],
            ["Capacity factor", "Generation ÷ (kWp × 8,760 h). Roughly 10–25% is normal for solar", "Simple Cal"],
            ["Peak power", "The highest hourly AC output in the typical year", "Advanced Cal"],
            ["DC capacity", "Rated power of the panels in your string design. It can differ slightly from the target size", "Advanced Cal"],
            ["Row shading loss", "Energy lost because rows shade each other. Already subtracted from the yield", "Both, Polygon mode"],
          ]}
        />
        <P>On Advanced Cal, the performance ratio is the last bar of the energy losses chart.</P>
        <LossWaterfallFigure />
        <WikiCallout variant="info">
          Specific yield and performance ratio are the two most useful metrics for comparing designs at the same site,
          because system size doesn&rsquo;t affect them.
        </WikiCallout>
      </>
    ),
  },
  RESULTS_CHARTS,
  {
    id: "w-self-consumption",
    title: "Load Profiles & Self-Consumption",
    tagline: "Matching solar generation against your own demand, hour by hour.",
    section: "Load & Storage",
    content: (
      <>
        <p className="text-sm text-ink-600">
          Self-consumption analysis compares your hourly generation shape against your hourly load shape
          — not just annual totals — because a kWh generated at noon and a kWh generated at 7pm are worth
          very different amounts if you can&rsquo;t export or store the difference.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Self-consumption ratio (SC%)</h3>
        <WikiFormula tex="SC\% = \frac{\text{energy used directly on-site}}{\text{total generation}} \times 100" />
        <p className="text-sm text-ink-600">
          Driven mainly by how well your load shape overlaps the solar curve. A daytime-heavy load
          (office, factory) self-consumes far more than a residential evening-peaked one, at the same
          system size.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Self-sufficiency ratio (SS%)</h3>
        <WikiFormula tex="SS\% = \frac{\text{energy used directly on-site}}{\text{total load}} \times 100" />
        <p className="text-sm text-ink-600">
          The flip side — what share of your total consumption is met by solar rather than grid import.
          SS% falls as system size grows relative to load (each extra kWp increasingly gets exported
          rather than displacing more import), while SC% falls as load grows relative to system size.
        </p>
        <SelfConsumptionFigure />
        <WikiCallout variant="tip">
          Oversizing a system without storage or demand-shifting quickly hits diminishing returns: SC%
          drops sharply once generation exceeds midday load, because the surplus can only be exported at
          the (usually much lower) feed-in tariff.
        </WikiCallout>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Energy balance</h3>
        <p className="text-sm text-ink-600">
          The four flows — generation, self-consumed, exported, and grid-imported — always balance:
          generation = self-consumed + exported, and load = self-consumed + grid import. The Financial
          tab&rsquo;s Energy Balance card shows this split without a battery, using the average day of each
          month. Real days vary more, so actual self-consumption is usually a little lower.
        </p>
      </>
    ),
  },
  {
    id: "w-battery-sizing",
    title: "Battery Sizing & Chemistry",
    tagline: "How the optimizer picks a recommended battery size, and what chemistry actually changes.",
    section: "Load & Storage",
    content: (
      <>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Chemistry comparison</h3>
        <WikiRefTable
          head={["Chemistry", "Depth of discharge", "Round-trip efficiency", "Cycle life", "Notes"]}
          rows={[
            ["LFP (LiFePO4)", "90%", "96%", "~4000 cycles", "Best cycle life, tolerates partial state-of-charge — the default choice for daily solar cycling"],
            ["NMC (Lithium)", "80%", "94%", "~2000 cycles", "Higher energy density, more common in EV-derived storage"],
            ["Lead-acid (VRLA)", "50%", "80%", "~500 cycles", "Lowest upfront cost, heaviest, shortest life, low usable DoD"],
          ]}
        />
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Dispatch simulation</h3>
        <p className="text-sm text-ink-600">
          For each candidate battery size, the optimizer runs an hour-by-hour dispatch: excess solar
          charges the battery (up to its C-rate and usable capacity), a deficit discharges it, and
          whatever&rsquo;s left over exports to (or imports from) the grid. Sizes are tested from 0 up to your
          maximum in 0.5 kWh steps.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Finding the recommended size</h3>
        <p className="text-sm text-ink-600">
          The sweep plots self-sufficiency and annual saving against battery size — both curves rise
          steeply at first, then flatten as the battery starts sitting full/empty more often. The
          optimizer recommends the &ldquo;knee&rdquo; of that curve: the largest size where each
          additional kWh still buys at least 1 percentage point of extra self-sufficiency. Beyond that
          point you&rsquo;re paying for capacity that mostly goes unused.
        </p>
        <BatterySweepFigure />
        <WikiCallout variant="info">
          See <a href="#w-lcoe" className="text-blueprint-600 hover:underline">LCOE vs LCOS</a>{" "}
          for how the battery&rsquo;s own levelized cost is computed, and how it should be compared against the
          buy/sell tariff spread rather than against LCOE directly.
        </WikiCallout>
        <WikiCallout variant="warn">
          The year is built from twelve average days, one per month, repeated. Seasons are included, but runs of cloudy
          or very sunny days are not. Real self-sufficiency is usually somewhat lower than shown. Battery ageing is not
          modelled either.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-lcoe",
    title: "LCOE vs LCOS, Explained",
    tagline: "What generation actually costs per kWh — and why storage needs its own version of the same idea.",
    section: "Financial",
    content: (
      <>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Levelized cost of energy (LCOE)</h3>
        <p className="text-sm text-ink-600">The lifetime average cost of generating one kWh from your PV system:</p>
        <WikiFormula tex="LCOE = \frac{C_0 + \sum_{n=1}^{N} \frac{C_{O\&M,n}}{(1+r)^n}}{\sum_{n=1}^{N} \frac{E_n}{(1+r)^n}}" />
        <WikiVars
          items={[
            { symbol: "C_0", desc: "upfront cost, after any subsidy" },
            { symbol: "C_{O\\&M,n}", desc: "O&M cost in year n. The app raises it by 2.5% every year" },
            { symbol: "E_n", desc: "annual energy generated in year n, accounting for degradation" },
            { symbol: "r", desc: "discount rate — the time value of money" },
            { symbol: "N", desc: "project lifetime (years, typically 25)" },
          ]}
        />
        <LcoeFigure />
        <WikiCallout variant="tip">
          LCOE below the prevailing grid tariff means solar is cheaper than buying from the utility —
          but only for the kWh you use yourself. Exported energy earns the feed-in tariff instead. To see how sunlight,
          build cost and financing move LCOE around the world, open the{" "}
          <WikiLink to="/#world">Atlas maps</WikiLink>.
        </WikiCallout>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Levelized cost of storage (LCOS)</h3>
        <p className="text-sm text-ink-600">
          LCOS answers the same question for a battery: what does it cost, per kWh cycled through the
          battery over its life, to store and discharge energy? SolarHarvest&rsquo;s battery optimizer
          computes it as:
        </p>
        <WikiFormula
          tex="LCOS = \frac{C_\text{battery}}{\text{DoD} \times \text{cycle life}}"
          caption="An LFP battery at $200/kWh, 90% DoD and 4000 cycles: LCOS ≈ $0.056/kWh. Efficiency losses and the cost of charging are left out."
        />
        <LcosFigure />
        <WikiCallout variant="warn">
          LCOE and LCOS are not interchangeable — mixing them up leads to bad decisions. LCOE is the
          cost of the electron the moment it&rsquo;s generated; LCOS is the extra cost of moving that
          electron in time. A battery is only worth adding when the value of shifting consumption
          (LCOS) is less than the tariff spread it&rsquo;s arbitraging.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-npv",
    title: "NPV & IRR",
    tagline: "The two standard measures of investment attractiveness.",
    section: "Financial",
    content: (
      <>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Net present value (NPV)</h3>
        <WikiFormula tex="NPV = -C_0 + \sum_{n=1}^{N} \frac{CF_n}{(1+r)^n}" />
        <WikiVars
          items={[
            { symbol: "CF_n", desc: "net cash flow in year n: revenue minus O&M" },
            { symbol: "r", desc: "discount rate" },
            { symbol: "C_0", desc: "initial investment, after any subsidy" },
          ]}
        />
        <p className="text-sm text-ink-600">
          <strong className="text-ink-900">Decision rule:</strong>{" "}NPV &gt; 0 → project creates value.
          NPV &lt; 0 → destroys value. NPV = 0 → exactly breaks even at the discount rate.
        </p>
        <H3>What changes from year to year</H3>
        <WikiRefTable
          head={["Item", "In the model"]}
          rows={[
            ["Output", "Falls by your degradation rate, 0.5% a year to start"],
            ["Electricity tariff", "Rises by your escalation rate, 2% a year to start"],
            ["Feed-in tariff", "Stays the same every year"],
            ["O&M cost", "Rises 2.5% a year"],
            ["Tax and loans", "Not included"],
          ]}
        />
        <P>
          All output earns the electricity tariff unless you turn on &ldquo;Model self-consumption&rdquo;. Then your own
          use earns the tariff, and the rest earns the feed-in rate.
        </P>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Internal rate of return (IRR)</h3>
        <p className="text-sm text-ink-600">IRR is the discount rate that makes NPV exactly zero:</p>
        <WikiFormula tex="0 = -C_0 + \sum_{n=1}^{N} \frac{CF_n}{(1+IRR)^n}" caption="Solved numerically (Newton-Raphson) — there's no closed form." />
        <NpvIrrFigure />
        <WikiCallout variant="info">
          Compare IRR with your discount rate: the return you could earn elsewhere, or your cost of borrowing. The
          project is worthwhile when IRR is higher. If the cash flow never recovers the cost, there may be no
          meaningful IRR.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-payback",
    title: "Payback Period",
    tagline: "The simplest financial metric — and its two flavors.",
    section: "Financial",
    content: (
      <>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Simple payback</h3>
        <p className="text-sm text-ink-600">
          The number of years of undiscounted net cash flow it takes to recover the initial investment —
          add up net revenue year by year until it crosses zero. The app counts part of the last year too, so you may
          see 7.4 years rather than 8. This is the payback shown on the Financial tab.
        </p>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Discounted payback</h3>
        <p className="text-sm text-ink-600">
          The same idea, but each year&rsquo;s cash flow is first discounted to present value — always
          longer than simple payback. The app doesn&rsquo;t show it, but the figure below compares the two.
        </p>
        <PaybackFigure />
        <WikiCallout variant="warn">
          Payback period ignores everything that happens after the crossover point — a system with a
          6-year payback and a 15-year useful life is not automatically better than one with an 8-year
          payback and a 30-year life. Use NPV or IRR to compare projects of different lifetimes fairly;
          payback is best read as a liquidity/risk check, not a profitability ranking.
        </WikiCallout>
        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Cash flow table</h3>
        <p className="text-sm text-ink-600">
          The Financial tab&rsquo;s year-by-year table shows, for each year: degraded generation, the
          electricity tariff (after escalation), revenue, O&amp;M cost, net cash flow, and cumulative
          cash flow — the same numbers the cumulative cashflow chart plots, in raw form for export.
        </p>
      </>
    ),
  },
  {
    id: "w-capex-est",
    title: "What a Solar System Actually Costs",
    tagline: "CAPEX is the sticker price, OPEX is what you keep paying — a realistic design accounts for both.",
    section: "Financial",
    content: (
      <>
        <p className="text-sm text-ink-600">
          Capital expenditure (CAPEX) is the total upfront investment to procure, install, and
          commission a PV system — the C₀ term in every financial metric above. It is the single most
          important input to any PV financial model, and it&rsquo;s also the easiest number to get
          wrong with a single blended $/W figure.
        </p>
        <WikiFormula
          tex="C_0 = \left(\sum_{i} r_i \cdot W_p\right) \times \left(1 + \frac{\%_\text{EPC}}{100}\right) \times \left(1 + \frac{\%_\text{cont}}{100}\right)"
          caption="ri — unit cost of line item i ($/Wp); Wp — installed DC peak power; %EPC — engineering & commissioning fee; %cont — contingency reserve."
        />

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">Why line items differ by system type</h3>
        <p className="text-sm text-ink-600">
          Rooftop, ground-mount, and floating (FPV) systems need genuinely different physical plant —
          floating solar in particular replaces racking with pontoons and mooring, and adds marine
          cabling and shore landing costs that a rooftop system never sees.
        </p>
        <H3>Starting values in the estimator</H3>
        <WikiRefTable head={["Item, $/Wp or % of subtotal", "Rooftop", "Ground", "Floating"]} rows={[...CAPEX_ROWS, ...COST_TOTALS]} />
        <p className="text-sm text-ink-600">
          Each range runs across the three project scales, and larger projects usually cost less per watt. Some items,
          such as cables and grid connection, are left out of the table but included in the totals.
        </p>
        <CapexFigure />
        <WikiCallout variant="tip">
          These are our own estimates, not quotes or published benchmarks, so replace them with local prices.
          The estimator shows ±30% around the build cost and ±25% around the running cost. Use it for early
          screening only.
        </WikiCallout>

        <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">OPEX doesn&rsquo;t stop after commissioning</h3>
        <p className="text-sm text-ink-600">
          Yearly operation and maintenance covers inspection, cleaning, inverter service, insurance, monitoring and a
          reserve for replacing inverters. Ground and floating systems add items such as land lease, vegetation or
          anchor checks. The estimator has {OPEX_ITEMS} kinds of item in all, and the total feeds every LCOE and NPV
          calculation.
        </p>
      </>
    ),
  },
  ATLAS_ARTICLE,
  {
    id: "w-glossary",
    title: "Glossary",
    tagline: "Quick reference for terms used throughout SolarHarvest.",
    section: "Reference",
    content: (
      <WikiRefTable
        head={["Term", "Meaning"]}
        rows={[
          ["Backtracking", "Trackers turning back towards flat at low sun so rows don't shade each other"],
          ["C-rate", "How fast a battery charges or discharges compared with its size. 0.5 means 5 kW for 10 kWh"],
          ["Capacity factor", "Output as a share of running at full rated power all year"],
          ["Clipping", "Output lost because the panels offer more than the inverter can pass on"],
          ["Cold Voc", "Open-circuit voltage at the coldest design temperature, the highest the equipment will see"],
          ["DC/AC ratio", "Panel power ÷ inverter power"],
          ["DoD", "Depth of discharge: the usable share of a battery's capacity per cycle"],
          ["ERA5 / SARAH", "The weather records PVGIS draws on. ERA5 is a global weather model, SARAH comes from satellites"],
          ["Ground coverage (GCR)", "Row depth ÷ row pitch: how tightly rows are packed"],
          ["Imp / Vmp", "Current and voltage at maximum power"],
          ["IRR", "Internal rate of return: the discount rate at which NPV is zero"],
          ["Isc / Voc", "Short-circuit current and open-circuit voltage: the highest current and voltage a panel gives"],
          ["kWp", "Kilowatts-peak: rated panel power under standard test conditions"],
          ["LCOE", "Levelized cost of energy: lifetime cost per kWh produced"],
          ["LCOS", "Levelized cost of storage: battery cost per kWh stored over its life"],
          ["MPPT", "Maximum power point tracking: how the inverter finds the voltage that gives the most power"],
          ["MPPT window", "The voltage range in which an inverter can do that"],
          ["NPV", "Net present value: lifetime profit in today's money"],
          ["P10–P90 band", "On the daily curve, the range that covers 8 out of 10 days"],
          ["P50 / P90", "Yearly energy reached in 50% / 90% of years. P90 is the cautious figure"],
          ["POA", "Plane of array: the tilted surface of the panels, where sunlight is measured"],
          ["PR", "Performance ratio: actual output ÷ ideal output from the same sunlight"],
          ["Self-consumption", "Share of your solar energy used on site"],
          ["Self-sufficiency", "Share of your electricity use that doesn't come from the grid"],
          ["STC", "Standard test conditions: 1000 W/m² of sunlight, a 25 °C cell and a standard spectrum"],
          ["String", "Panels wired in series"],
          ["TMY", "Typical meteorological year, built from the most representative months on record"],
        ]}
      />
    ),
  },
];
