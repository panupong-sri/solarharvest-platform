import type { WikiArticle } from "./articles";
import { H3, P, WikiCallout, WikiLink, WikiRefTable } from "./WikiPrimitives";
import { WikiFormula } from "./WikiFormula";
import { ClippingFigure, OperatingPointFigure, StringVoltageFigure } from "./figures/equipment";
import { HOT_CELL_C } from "@/lib/stringDesign";
import { DEFAULT_LAYOUT_CONFIG } from "@/lib/store";

export const LAND_OR_SIZE: WikiArticle = {
  id: "w-land-or-size",
  title: "Start from Land or from Size",
  tagline: "Two ways into the same design, depending on what you already know.",
  section: "Getting Started",
  content: (
    <>
      <WikiRefTable
        head={["", "Polygon", "Single point"]}
        rows={[
          ["You know", "The roof or field", "The system size"],
          ["You do", "Trace the outline on the map", "Pick one location and enter kWp"],
          ["You learn", "How many panels and kWp fit", "How much area the system needs"],
          ["Row shading", "Included in the yield", "Not included"],
          ["Layout drawing and 3D view", "Yes", "No"],
        ]}
      />
      <H3>From land to capacity</H3>
      <P>
        In Polygon mode the layout appears right under the map. The app places real-size panels in rows inside your
        outline, leaves out the edge setback, then keeps only the share set by Utilization. The rest is left for
        walkways, inverters and other equipment.
      </P>
      <P>
        The capacity that fits is a suggestion. Your system size changes only when you click the &ldquo;Use … kWp&rdquo;
        button, so you can also plan for less than the site could hold.
      </P>
      <H3>From capacity to land</H3>
      <P>
        In Single point mode the results show the area required. This runs the same layout rules backwards: panels
        needed, divided by Utilization, times the ground each one takes up at your row pitch, plus the setback. It
        assumes a square site, so a long or irregular one needs more.
      </P>
      <WikiCallout variant="info">
        {`Both directions start from ${DEFAULT_LAYOUT_CONFIG.modWp} W panels, a ${DEFAULT_LAYOUT_CONFIG.pitchM} m row pitch, a ${DEFAULT_LAYOUT_CONFIG.setbackM} m setback and ${DEFAULT_LAYOUT_CONFIG.utilizationPct}% utilization. `}
        Picking a module on the Advanced Cal tab updates the panel power and scales its size to match. See{" "}
        <WikiLink to="w-row-spacing">Row Spacing &amp; Shading</WikiLink>{" "}
        for choosing the pitch.
      </WikiCallout>
      <P>
        The panel count is a planning estimate. It doesn&rsquo;t know about trees, chimneys, slopes or what the roof can
        carry.
      </P>
    </>
  ),
};

export const SIMPLE_VS_ADVANCED: WikiArticle = {
  id: "w-simple-vs-advanced",
  title: "Simple Cal vs Advanced Cal: Why They Differ",
  tagline: "Two honest answers to slightly different questions.",
  section: "Physics",
  content: (
    <>
      <P>
        Run the same site on both tabs and the totals won&rsquo;t match. That is expected. They use different weather,
        and they count different losses.
      </P>
      <WikiRefTable
        head={["", "Simple Cal", "Advanced Cal"]}
        rows={[
          ["Weather", "1 to 5 real years, ending in 2022", "One typical year"],
          ["Panels", "A technology, such as crystalline silicon", "A real module, from its electrical ratings"],
          ["Inverter", "Part of System losses", "A real inverter, with its power limit"],
          ["Dirt, wiring, mismatch", "Part of System losses, 14% to start", "Not included"],
          ["Rooftop heat", "A fixed temperature penalty, 3 °C to start", "Close-mount temperature model, every hour"],
          ["Cooling over water", "A fixed temperature gain, 5 °C to start", "Cooler air in the temperature model"],
          ["Good or bad years", "P50, P75 and P90", "No, a typical year only"],
        ]}
      />
      <WikiCallout variant="warn">
        Advanced Cal leaves out dirt, wiring and module mismatch, so it often shows more energy than Simple Cal for the same
        system. A real system delivers somewhat less than Advanced Cal shows.
      </WikiCallout>
      <H3>Which one to use</H3>
      <P>
        Use Simple Cal to compare sites, angles and sizes, and when you need a cautious P90 figure. Use Advanced Cal to choose
        equipment, check string voltages, and see clipping and where energy is lost. To compare two designs, stay on one
        tab.
      </P>
    </>
  ),
};

export const TRACKERS: WikiArticle = {
  id: "w-trackers",
  title: "Trackers & Backtracking",
  tagline: "Following the sun gives more energy per panel, at the cost of space and money.",
  section: "Layout & Geometry",
  content: (
    <>
      <WikiRefTable
        head={["Type", "How it moves", "What it needs"]}
        rows={[
          ["Fixed", "Never", "The least space and upkeep"],
          ["Single-axis", "Turns from east to west through the day", "Wider rows and motors"],
          ["Dual-axis", "Also follows the sun's height, so it always faces the sun", "The most space and the highest cost"],
        ]}
      />
      <H3>Backtracking</H3>
      <P>
        Early and late in the day, a row turned fully to the sun would shade the row behind it. The app assumes
        single-axis trackers turn back towards flat at those times. No panel is shaded, but each one catches less light.
        That lost light is what the app reports as row shading loss for trackers, and wider rows reduce it.
      </P>
      <P>
        Trackers need much wider rows than fixed panels to reach a 1% loss, so a limit of 3&ndash;5% is more realistic
        when you search for a pitch.
      </P>
      <H3>What each tab assumes</H3>
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-600">
        <li>On Simple Cal, single-axis trackers always turn about a horizontal north–south axis, because PVGIS does.</li>
        <li>On Advanced Cal, you choose the axis direction. Without a traced layout, rows are assumed to cover 40% of the ground.</li>
        <li>Row shading isn&rsquo;t calculated for dual-axis trackers, so their yield is a little optimistic when rows are close.</li>
        <li>Rooftop panels are always fixed.</li>
      </ul>
      <WikiCallout variant="tip">
        The Atlas compares fixed, East-West and tracking layouts in 19 places, by panel, by hectare and by cost. See{" "}
        <WikiLink to="/#arrangements">Fixed, East-West or tracking?</WikiLink>
      </WikiCallout>
    </>
  ),
};

export const EQUIPMENT_ARTICLES: WikiArticle[] = [
  {
    id: "w-string-design",
    title: "String Design & Voltage Limits",
    tagline: "Why cold mornings set the longest string and hot afternoons set the shortest.",
    section: "Equipment",
    content: (
      <>
        <P>
          A string is a group of panels wired one after another. Their voltages add up while the current stays the same.
          The inverter accepts only a certain voltage range, so the number of panels per string has an upper and a lower
          limit.
        </P>
        <H3>The upper limit: cold</H3>
        <P>
          Panel voltage rises as cells get colder. The highest voltage comes on a cold, bright morning before the
          inverter starts, when the string sits at its open-circuit voltage.
        </P>
        <WikiFormula
          tex="V_\text{oc,cold} = V_\text{oc} + \beta_\text{oc}\,(T_\text{min} - 25) \qquad N_\text{max} = \left\lfloor \frac{V_\text{limit}}{V_\text{oc,cold}} \right\rfloor"
          caption="βoc is negative, in volts per °C. Tmin is the design minimum temperature you enter."
        />
        <H3>The lower limit: heat</H3>
        <P>
          Voltage falls as cells warm. If the string&rsquo;s working voltage (Vmp) drops below the bottom of the
          inverter&rsquo;s MPPT window, the inverter can&rsquo;t hold the panels at their best point. The app requires Vmp
          at 25 °C to sit inside the window, and recommendations are also checked at a {HOT_CELL_C} °C cell.
        </P>
        <StringVoltageFigure />
        <WikiCallout variant="warn">
          The CEC list has no maximum input voltage or current. For CEC inverters the app uses the top of the MPPT window
          as a cautious voltage limit, and shows the rated current for information only. Check both on the datasheet
          before you build. If you enter a custom inverter, its own limits are used.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-dc-ac",
    title: "DC/AC Ratio & Clipping",
    tagline: "Why more panel power than inverter power is usually a good idea.",
    section: "Equipment",
    content: (
      <>
        <WikiFormula tex="\text{DC/AC} = \frac{\text{panel power (kWp)}}{\text{inverter AC power (kW)}}" />
        <P>
          Panels rarely reach their rated power, because they run warm and the sun is seldom straight on. A slightly
          smaller inverter is therefore busy for more hours. If the panels do offer more than it can pass on, the extra is
          lost. That is clipping.
        </P>
        <WikiRefTable
          head={["Ratio", "What the String Designer says"]}
          rows={[
            ["Below 0.8", "Undersized: the inverter is larger than the panels need"],
            ["0.8 to 1.3", "Good"],
            ["1.3 to 1.5", "Moderate clipping"],
            ["Above 1.5", "Heavy clipping: use fewer strings or a lower ratio"],
          ]}
        />
        <ClippingFigure />
        <P>
          For your own design, run the simulation and look at the output duration curve. It shows how many hours a year the
          inverters sit at their limit and how much energy is clipped. See{" "}
          <WikiLink to="w-results-charts">Reading the Results Charts</WikiLink>.
        </P>
      </>
    ),
  },
  {
    id: "w-recommendations",
    title: "How Equipment Is Recommended",
    tagline: "What the app checks before it suggests a module or inverter.",
    section: "Equipment",
    content: (
      <>
        <P>
          Choose a module and the app searches the CEC list for inverters that suit it, or the other way round. For every
          candidate it tries different string lengths and inverter counts, and keeps the best design.
        </P>
        <H3>A design must</H3>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-600">
          <li>keep cold Voc below the voltage limit, and Vmp at 25 °C inside the MPPT window</li>
          <li>come within 5% of your target size</li>
          <li>have a DC/AC ratio between 1.10 and 1.30, or wider if your target lies outside that range</li>
          <li>stay within the input current limit, when a custom inverter gives one</li>
        </ul>
        <H3>Then they are ranked by</H3>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-600">
          <li>staying in the MPPT window with {HOT_CELL_C} °C cells</li>
          <li>an MPPT window that reaches the usual voltage class for the system size</li>
          <li>a power rating inside the usual range for the system size</li>
          <li>closeness to your target size and DC/AC ratio</li>
          <li>fewer inverters, then longer strings</li>
        </ol>
        <P>
          If fewer than three good matches turn up, the search widens to smaller and larger equipment and says so next to
          each result. Near-identical products are merged into one line.
        </P>
        <WikiCallout variant="warn">
          This is an electrical match only. Price, availability, warranty and local approval aren&rsquo;t considered, and
          the list includes older products.
        </WikiCallout>
      </>
    ),
  },
  {
    id: "w-live-iv",
    title: "Module to Grid: The Live I-V Curve",
    tagline: "What the 3D electrical view on the Advanced Cal tab shows, and how the inverter picks its working point.",
    section: "Equipment",
    content: (
      <>
        <H3>From one module to the whole system</H3>
        <WikiRefTable
          head={["Level", "What adds up", "What stays the same"]}
          rows={[
            ["Modules in series → string", "Voltage", "Current"],
            ["Strings in parallel → inverter input", "Current", "Voltage"],
            ["Inverters in parallel → system", "AC current and power", "AC voltage"],
          ]}
        />
        <P>
          The System hierarchy in the String Designer shows the ratings at each level. With a traced polygon, the 3D view
          in the Advanced Cal results also draws the wiring and a live curve for one inverter. Press Play to watch it through
          the day.
        </P>
        <H3>The load line</H3>
        <P>
          At each moment the panels can work anywhere on their I-V curve. The inverter chooses the point by acting like a
          resistance, R = V / I. On the chart that is a straight line with slope 1/R, and the system works where it
          crosses the curve.
        </P>
        <WikiRefTable
          head={["State", "What is happening"]}
          rows={[
            ["MPPT", "The inverter holds the point of maximum power"],
            ["Edge of MPPT window", "The best voltage is outside the inverter's range, so it stays at the edge and loses some power"],
            ["Clipping", "The panels offer more than the rated input, so the inverter moves to a higher voltage where they give less"],
            ["Off", "Too little light, or too little voltage, to start"],
          ]}
        />
        <OperatingPointFigure />
        <WikiCallout variant="info">
          The live view assumes a clear sky, 25 °C air, light wind, and no row shading or cable losses. With floating
          panels the air is cooler by your cooling offset. It explains one moment and won&rsquo;t match the yearly yield,
          which uses real weather. For the equation behind the curve, see{" "}
          <WikiLink to="w-modelchain">What&rsquo;s a Single-Diode Model?</WikiLink>
        </WikiCallout>
      </>
    ),
  },
];

export const RESULTS_CHARTS: WikiArticle = {
  id: "w-results-charts",
  title: "Reading the Results Charts",
  tagline: "How much, when, and where the energy goes.",
  section: "Results",
  content: (
    <>
      <H3>When is it produced?</H3>
      <P>
        <strong className="text-ink-900">Average daily curve.</strong>{" "}
        The line is the average output at each hour, in the site&rsquo;s local time. The shaded band runs from P10 to P90
        of the days: output was inside it on 8 days out of 10. Over a whole year the band mixes weather with seasons. Pick
        one month to see mostly weather.
      </P>
      <P>
        <strong className="text-ink-900">Hourly generation, every day.</strong>{" "}
        Each column is a day and each row is an hour, so the whole year fits in one picture. Pale vertical stripes are cloudy
        days. The curved edges show sunrise and sunset moving with the seasons. Click a day to see its curve.
      </P>
      <WikiCallout variant="info">
        On Simple Cal, averages use all the years you chose, while the band and the daily view use only the latest one. On
        Advanced Cal, everything comes from one typical year.
      </WikiCallout>
      <H3>Where does the energy go? (Advanced Cal only)</H3>
      <P>
        <strong className="text-ink-900">Energy losses.</strong>{" "}
        The chart starts from what the panels would make at their rated efficiency, then removes one loss at a time. What
        remains is the performance ratio.
      </P>
      <WikiRefTable
        head={["Step", "Cause"]}
        rows={[
          ["Reflection", "Light bounces off the glass at low sun angles. Not modelled for dual-axis trackers"],
          ["Low light", "Efficiency changes slightly in weak sun. This can also be a small gain"],
          ["Heat", "Cells above 25 °C lose voltage. In cold places this can be a gain"],
          ["Inverter conversion", "Energy used turning DC into AC"],
          ["Inverter clipping", "Output above the inverter's limit"],
          ["Row shading", "Fixed rows only, in Polygon mode. For trackers it is already left out of the ideal output"],
        ]}
      />
      <P>
        <strong className="text-ink-900">Output duration curve.</strong>{" "}
        All 8,760 hours sorted from highest to lowest. A flat top means the inverters are at their limit, and the shaded
        part above it is clipped energy. Where the curve meets zero tells you how many hours a year the system produces
        anything.
      </P>
      <WikiCallout variant="tip">
        If the top is flat for hundreds of hours, try a lower{" "}
        <WikiLink to="w-dc-ac">DC/AC ratio</WikiLink>. If output never comes near the limit, the inverter may be larger
        than you need.
      </WikiCallout>
      <P>
        Losses from dirt, wiring and mismatch never
        appear here, because Advanced Cal doesn&rsquo;t simulate them.
      </P>
    </>
  ),
};
