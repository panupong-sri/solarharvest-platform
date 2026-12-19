/**
 * Plain-language definitions shown by the (i) icons (components/ui/info-tip).
 * Each one describes what this app calculates, so check the code named in a
 * section's comment before changing its wording.
 */
export type Definition = { title: string; text: string };

const define = <K extends string>(defs: Record<K, Definition>) => defs;

export const DEFINITIONS = define({
  // ---- Site and layout: lib/sitePlan.ts, lib/landEstimate.ts, lib/rowShading.ts
  siteMode: {
    title: "Single point or polygon",
    text: "Single point uses one location and a system size you enter. Polygon uses the area you trace to work out how many panels fit. Its yield is calculated at the centre of the site.",
  },
  landRequired: {
    title: "Area required",
    text: "The whole site a system of this size needs: the panels plus row gaps, edge setback and spare space. It assumes a square site.",
  },
  landArea: {
    title: "Area",
    text: "Total site area in square metres, including row gaps, edge setback and the space left free by Utilization. It is larger than the panel surface itself.",
  },
  hectares: { title: "Hectares", text: "The same site area in hectares. 1 ha = 10,000 m², about 6.25 rai." },
  panelsNeeded: {
    title: "Panels",
    text: "Number of panels needed to reach the system size: system size ÷ module power, rounded up.",
  },
  landIntensity: {
    title: "Land intensity",
    text: "Peak panel power installed per square metre of the whole site, not per square metre of panel. Higher means the land is used more densely.",
  },
  layoutEstimation: {
    title: "Layout estimation",
    text: "Places real-size panels in rows inside the area you traced, keeping the edge setback and row pitch, and counts how many fit.",
  },
  panelsFit: {
    title: "Panels",
    text: "Panels counted for this site: the positions that fit inside your polygon × Utilization.",
  },
  layoutCapacity: { title: "Capacity", text: "Number of panels × module power. This is the DC peak power the site can hold." },
  rows: { title: "Rows", text: "Number of panel rows that fit across the site at the current row pitch." },
  siteArea: { title: "Site area", text: "Ground area inside the polygon you traced, including the edge setback." },
  groundCoverage: {
    title: "Ground coverage",
    text: "Share of the ground covered by panels within the rows, seen from above: row depth ÷ row pitch. It ignores the edge setback. Higher packs in more panels but causes more row shading.",
  },
  moduleLength: { title: "Module length", text: "Length of the long side of one panel, from its datasheet." },
  moduleWidth: { title: "Module width", text: "Length of the short side of one panel, from its datasheet." },
  modulePower: {
    title: "Module power",
    text: "Rated peak power of one panel in watts (Wp), measured under standard test conditions: 1000 W/m² of sunlight and a 25 °C cell.",
  },
  moduleSize: { title: "Module W × L", text: "Width and length of one panel, as entered in the layout settings." },
  moduleOrientation: {
    title: "Module orientation",
    text: "Portrait puts the long side up the slope. Landscape puts the long side along the row, which makes each row shallower.",
  },
  rowArrangement: {
    title: "Row arrangement",
    text: "Standard rows all face the same way. E-W pairs place panels back to back, one facing east and one facing west, to fit more on the site.",
  },
  roofType: {
    title: "Roof type",
    text: "Flat roofs use tilted racks with gaps between rows. On a pitched roof the panels lie flush with the roof, so rows sit close together with no shading gap.",
  },
  rowPitch: {
    title: "Row pitch",
    text: "Distance from the front edge of one row to the front edge of the next, measured along the ground. It includes the row itself, so the clear gap is smaller. A wider pitch means less shading but more land.",
  },
  ewGap: { title: "Gap within a pair", text: "Space between the east-facing and west-facing panel in each E-W pair." },
  edgeSetback: {
    title: "Edge setback",
    text: "Empty strip kept free of panels along the whole site boundary, for access, fire safety or wind.",
  },
  utilization: {
    title: "Utilization",
    text: "Share of the available panel positions actually used. The rest is left for walkways, inverters and other equipment. 85% leaves 15% free.",
  },
  optimalPitch: {
    title: "Find optimal row pitch",
    text: "Suggests a row pitch for the goal you choose, using the sun's path at this location under a clear sky. Nothing changes until you click Apply.",
  },
  shadingLoss: {
    title: "Shading loss",
    text: "Share of yearly energy lost when one row casts a shadow on the next. This estimate assumes a clear sky all year.",
  },
  shadeLimit: {
    title: "Shading loss limit",
    text: "The highest yearly row-shading loss you accept. The app then finds the tightest rows that stay within it. 1% is the starting value.",
  },

  // ---- System configuration: backend/app/api/simulation.py
  trackingType: {
    title: "Tracking type",
    text: "Fixed panels never move. Single-axis trackers turn from east to west during the day. Dual-axis trackers also follow the sun's height, so they always face it.",
  },
  tilt: {
    title: "Tilt angle",
    text: "Angle between the panel and flat ground. 0° lies flat and 90° stands upright. A tilt close to the site's latitude usually gives a good yearly yield.",
  },
  tiltSingleAxis: {
    title: "Tilt angle",
    text: "Not used for the yield with single-axis tracking on this tab. PVGIS assumes the tracker's axis is horizontal.",
  },
  azimuth: {
    title: "Azimuth angle",
    text: "Compass direction the panels face, measured from south: 0° is south, −90° east, +90° west and ±180° north.",
  },
  axisSimple: {
    title: "Tracking axis direction",
    text: "Direction the tracker's axis points. PVGIS always uses a north–south axis, so changing this does not change the yield on this tab. It does change the layout. Use Advanced Cal to simulate another axis.",
  },
  axisAdvanced: {
    title: "Tracking axis direction",
    text: "Direction the tracker's axis points. 0° runs north–south, so the panels turn from east to west. That usually gives the best yield.",
  },
  systemType: {
    title: "System type",
    text: "How the panels are installed. It changes how hot they run: rooftop panels get less airflow and lose some yield, while floating panels are cooled by the water and gain some.",
  },
  roofPitch: {
    title: "Roof pitch helper",
    text: "Enter your roof slope in degrees, or as rise:run such as 4:12. It is converted to an angle and fills in the tilt.",
  },
  rooftopTemp: {
    title: "Close-mount temperature penalty",
    text: "How much hotter the cells run because air cannot flow freely behind the panels. Each extra degree lowers the yield by about 0.3–0.4%, depending on the technology.",
  },
  waterCooling: {
    title: "Water cooling effect",
    text: "How much cooler the cells run above water than on land. Each degree raises the yield by about 0.3–0.4%, depending on the technology.",
  },
  waterCoolingAdvanced: {
    title: "Water cooling offset",
    text: "Degrees subtracted from the air temperature before the simulation, to represent the cooler air above water.",
  },
  peakPower: {
    title: "Peak power",
    text: "Total rated DC power of all panels together, in kilowatts-peak (kWp), under standard test conditions: 1000 W/m² and a 25 °C cell. Real output is usually lower.",
  },
  systemLosses: {
    title: "System losses",
    text: "Losses in cables, the inverter, dirt and similar. 14% is a common estimate. Heat and reflection losses are calculated separately, and so is row shading in polygon mode, so leave them out.",
  },
  pvTechnology: {
    title: "Module technology",
    text: "The cell material, which sets how the panels respond to heat and weak light. Most panels sold today are crystalline silicon.",
  },
  historicalYears: {
    title: "Historical years for P50/P90",
    text: "How many past years of weather to use, ending in 2022. More years smooth out unusually sunny or cloudy ones. At least 2 are needed for P50, P75 and P90 to differ.",
  },
  terrainHorizon: {
    title: "Terrain horizon shading",
    text: "Takes into account hills and mountains that block the sun when it is low, using the PVGIS terrain map. It does not include trees, buildings or shading between rows.",
  },

  // ---- Results: lib/deriveStats.ts, backend/app/api/simulation.py
  annualGeneration: {
    title: "Annual generation",
    text: "AC energy the whole system is expected to deliver in an average year, after the losses in the model.",
  },
  dailyAverage: {
    title: "Daily average",
    text: "Annual generation ÷ 365. Real days vary with the weather and season.",
  },
  specificYield: {
    title: "Specific yield",
    text: "Yearly energy for each kWp installed: annual generation ÷ peak power. Use it to compare sites or designs of different sizes.",
  },
  irradiation: {
    title: "Irradiation on the panels",
    text: "Sunlight energy reaching each square metre of the panel surface in a year, at your tilt and azimuth. It is not the sunlight on flat ground. With tracking, it is measured on the moving panels. Row shading is not subtracted.",
  },
  irradiationAdvanced: {
    title: "Irradiation on the panels",
    text: "Sunlight energy reaching each square metre of the panel surface in a typical year, at your tilt and azimuth. It is not the sunlight on flat ground. With tracking, it is measured on the moving panels. For fixed panels, row shading is not subtracted.",
  },
  energyDensity: {
    title: "Energy density",
    text: "Yearly energy for each square metre of panel surface. The panel area is estimated from peak power and a typical efficiency for the technology. It leaves out row gaps, so it is smaller than the land required.",
  },
  performanceRatio: {
    title: "Performance ratio",
    text: "Actual output compared with ideal panels receiving the same sunlight: annual generation ÷ (irradiation on the panels × peak power). The gap to 100% is heat, reflection, system and row-shading losses. About 75–85% is common.",
  },
  fillFactor: {
    title: "Fill factor",
    text: "How close a panel's real maximum power comes to Voc × Isc. This is a typical value for the module technology you chose. It is not calculated from your design and does not affect the yield.",
  },
  co2Offset: {
    title: "CO₂ offset",
    text: "Emissions avoided if this energy replaces grid electricity: annual generation × 475 g of CO₂ per kWh, a world average. Your own grid may be higher or lower.",
  },
  capacityFactor: {
    title: "Capacity factor",
    text: "Annual generation as a share of what the system would make at full peak power for all 8,760 hours of the year. Nights and clouds keep it low: roughly 10–25% is normal for solar.",
  },
  peakOutput: {
    title: "Peak power",
    text: "The highest hourly AC output of the whole system in the typical year. It differs from DC capacity because of heat, losses and the inverter's limit.",
  },
  dcCapacity: {
    title: "DC capacity",
    text: "Rated power of all installed panels: modules per string × strings per inverter × inverters × module power. It can differ slightly from your target size.",
  },
  rowShadingLoss: {
    title: "Row shading loss",
    text: "Share of yearly energy lost because rows shade each other at your row pitch. For trackers, it is the light given up by turning back to avoid shade. It is already subtracted from the yield.",
  },
  p50p90: {
    title: "P50, P75 and P90",
    text: "Yearly energy expected to be reached in 50%, 75% or 90% of years. P90 is the cautious figure lenders often use. With 5 years of data or fewer, treat these as rough.",
  },
  monthlyChart: { title: "Monthly generation", text: "Energy produced in each calendar month of an average year." },
  dailyCurve: {
    title: "Average daily curve",
    text: "The line is the average output at each hour, in the site's local time. The shaded band covers 8 out of 10 days: the cloudiest tenth fall below it and the brightest tenth above. Pick a month to separate weather from seasons.",
  },
  lossWaterfall: {
    title: "Energy losses",
    text: "Starts from what the panels would make at their rated efficiency from the sunlight reaching them, then removes one loss at a time. Percentages are shares of that ideal. What is left is the performance ratio.",
  },
  durationCurve: {
    title: "Output duration curve",
    text: "All 8,760 hours of the year sorted from highest output to lowest. A flat top at the inverter limit means the inverter is clipping: the panels could have made more than it can pass on. A little clipping is normal when the DC/AC ratio is above 1.",
  },
  hourlyHeatmap: {
    title: "Hourly generation profile",
    text: "Monthly average shows typical output for each hour in each month. Every day shows all 365 days, so cloudy spells stand out. Times are local.",
  },

  // ---- Equipment and strings: lib/stringDesign.ts, lib/advisor.ts
  projectSetup: {
    title: "Project setup",
    text: "Suggests typical equipment ratings for your system size, based on IEC and NREL guidelines. They are a starting point, not a requirement.",
  },
  targetSize: {
    title: "Target system size",
    text: "Total DC panel power you are aiming for, in kWp. The final design may differ slightly because strings are whole numbers of modules.",
  },
  systemVoltage: { title: "System voltage", text: "Typical maximum DC voltage class for a system this size." },
  moduleClass: { title: "Module Wp class", text: "Typical rated power of one panel for a system this size." },
  maxModuleIsc: {
    title: "Max module Isc",
    text: "Highest panel short-circuit current that typical inverters for this system size accept.",
  },
  inverterSize: { title: "Inverter size", text: "Typical rated AC power of one inverter for a system this size." },
  inverterCountGuide: { title: "Inverter count", text: "Approximate number of inverters of that size needed for your target." },
  mpptTop: {
    title: "MPPT top",
    text: "Upper end of the voltage range in which the inverter can find the panels' maximum power. A higher value allows longer strings.",
  },
  modulesPerString: {
    title: "Modules per string",
    text: "Number of panels connected one after another in series. Their voltages add up, so the total must stay within the inverter's limits.",
  },
  dcAcRatio: {
    title: "DC/AC ratio",
    text: "Panel DC power ÷ inverter AC power. Above 1 means more panel power than inverter power, which is normal because panels rarely reach full output. 1.10–1.30 is typical. Higher ratios lose more energy to clipping at midday.",
  },
  pvModule: { title: "PV module", text: "The solar panel. Its electrical ratings set the string voltage and the energy produced." },
  inverter: { title: "Inverter", text: "Converts the panels' DC electricity into AC electricity for the grid or building." },
  equipmentSource: {
    title: "Equipment source",
    text: "CEC Database is the California Energy Commission's list of tested products. Custom specs lets you enter values from any datasheet.",
  },
  fitDatasheet: {
    title: "Fit from datasheet",
    text: "Enter the ratings printed on the datasheet. For a module, the app fits an electrical model to them.",
  },
  cellTechnology: { title: "Cell technology", text: "The cell material, listed on the panel's datasheet." },
  recommended: {
    title: "Recommended equipment",
    text: "Products from the CEC database whose voltage and power suit your chosen component, target size and DC/AC ratio.",
  },
  pmax: {
    title: "Pmax",
    text: "The panel's rated maximum power under standard test conditions (STC): 1000 W/m² and a 25 °C cell.",
  },
  moduleEfficiency: {
    title: "Module efficiency",
    text: "Share of the sunlight hitting the panel that becomes electricity under standard test conditions.",
  },
  vmp: { title: "Vmp", text: "Voltage at maximum power: the voltage at which a panel gives its highest output." },
  imp: { title: "Imp", text: "Current at maximum power: the current a panel delivers at its highest output." },
  voc: {
    title: "Voc",
    text: "Open-circuit voltage: the highest voltage a panel reaches, when nothing is connected. It rises in cold weather.",
  },
  vocCold: {
    title: "Cold Voc",
    text: "Open-circuit voltage at your design minimum temperature. This is the highest voltage the equipment will see, so it must stay below the inverter's limit.",
  },
  isc: {
    title: "Isc",
    text: "Short-circuit current: the highest current a panel gives under standard test conditions. It is used to check inverter input limits.",
  },
  tempCoeffPmax: {
    title: "Temperature coefficient of Pmax",
    text: "How much power changes for each °C the cell warms. It is negative: −0.35 %/°C means 0.35% less power per degree.",
  },
  tempCoeffVoc: {
    title: "Temperature coefficient of Voc",
    text: "How many volts Voc changes for each °C the cell warms. It is negative, so voltage rises in the cold.",
  },
  tempCoeffIsc: {
    title: "Temperature coefficient of Isc",
    text: "How many amps Isc changes for each °C the cell warms. It is small and positive.",
  },
  cellsInSeries: {
    title: "Cells in series",
    text: "Number of cells connected one after another inside the panel, from its datasheet. Half-cut panels list twice as many cells in total.",
  },
  moduleArea: { title: "Module area", text: "Surface area of one panel: length × width." },
  inverterAcPower: { title: "AC power", text: "The most AC power the inverter can deliver continuously. Output above this is clipped." },
  inverterDcPower: { title: "DC power", text: "DC input power at which the inverter reaches its rated AC output." },
  inverterEfficiency: { title: "Inverter efficiency", text: "Share of the DC input that comes out as AC power." },
  mpptWindow: {
    title: "MPPT window",
    text: "Voltage range in which the inverter can hold the panels at maximum power (maximum power point tracking). Keep the string's Vmp inside it.",
  },
  maxDcVoltage: {
    title: "Max DC voltage",
    text: "Highest DC voltage the inverter can withstand. The string's cold Voc must stay below it, or the inverter can be damaged.",
  },
  mpptUpperLimit: {
    title: "MPPT upper limit",
    text: "The CEC database does not list a maximum DC voltage, so the app uses the top of the MPPT range as a cautious limit. Check the datasheet for the real one.",
  },
  maxDcCurrent: {
    title: "Max DC current",
    text: "Highest total DC current the inverter accepts across all its inputs. The combined Isc of its strings must stay below it.",
  },
  ratedDcCurrent: {
    title: "Rated DC current",
    text: "DC current at the inverter's rated power. It is not the maximum allowed, so check the datasheet for that.",
  },
  stringDesigner: {
    title: "String designer",
    text: "A string is a group of panels wired in series. This card finds how many panels per string, strings per inverter and inverters suit your equipment.",
  },
  designMinTemp: {
    title: "Design minimum temperature",
    text: "The coldest temperature expected at the site in daylight. Panel voltage peaks in the cold, so this sets the longest safe string.",
  },
  voltageChecks: {
    title: "String voltage checks",
    text: "Vmp should stay inside the MPPT range so the inverter can collect full power, even when hot. Cold Voc must stay below the voltage limit.",
  },
  totalStrings: { title: "Total strings", text: "Strings needed to come closest to your target system size." },
  stringsPerInverter: {
    title: "Strings per inverter",
    text: "Number of strings connected in parallel to each inverter. Their currents add up while the voltage stays the same.",
  },
  numberOfInverters: {
    title: "Number of inverters",
    text: "Identical inverters in the system. Each one gets the same number of strings.",
  },
  dcInputCurrent: {
    title: "DC input current",
    text: "Combined short-circuit current of all strings on one inverter: strings per inverter × module Isc.",
  },
  stringConfiguration: {
    title: "String configuration",
    text: "The values the simulation uses. Leave a field empty for an automatic choice, or fill them from the String Designer.",
  },
  systemHierarchy: {
    title: "System hierarchy",
    text: "How ratings build up from one module to a string, an inverter and the whole system.",
  },
  dcPower: { title: "DC power", text: "Rated panel power at this level: the number of modules × Pmax." },
  acVoltage: {
    title: "AC voltage",
    text: "Grid-side voltage of the inverter. It only affects the AC current shown here, not the yield.",
  },
  acPhases: {
    title: "Phases",
    text: "1 for single-phase or 3 for three-phase connections. It only affects the AC current shown here, not the yield.",
  },
  acCurrent: { title: "AC current", text: "Current on the grid side at rated AC power, from the AC voltage and number of phases." },
  acPower: { title: "AC power", text: "Rated inverter output at this level. The system value is the inverter rating × the number of inverters." },

  // ---- 3D view: components/layout/Layout3DPreview, IvCurvePanel
  layout3d: {
    title: "3D layout",
    text: "A sample of up to 30 panels from your layout, with the real size, spacing and sun position. The yield uses the whole system.",
  },
  ivCurve: {
    title: "I-V curve",
    text: "Current the panels can give at each voltage, at the time of day chosen above, for one inverter. The inverter looks for the point with the most power.",
  },
  operatingVoltage: { title: "Voltage", text: "DC voltage at the inverter's input at this moment." },
  operatingCurrent: { title: "Current", text: "DC current flowing into one inverter at this moment." },
  operatingDc: { title: "DC power", text: "Voltage × current going into one inverter at this moment." },
  operatingAc: { title: "AC power", text: "Power coming out of one inverter at this moment, after conversion losses and clipping." },
  loadResistance: { title: "Load R", text: "The resistance the inverter presents to the panels: voltage ÷ current at the operating point." },
  loadSlope: { title: "Slope 1 / R", text: "Steepness of the load line on the chart. The operating point is where this line crosses the I-V curve." },
  lightOnModules: {
    title: "Light on modules",
    text: "Sunlight power hitting each square metre of the panel surface at this moment, assuming a clear sky.",
  },
  cellTemperature: { title: "Cell temperature", text: "Estimated temperature of the solar cells. Hotter cells give less voltage and power." },

  // ---- Load: lib/battery.ts
  loadBuilder: {
    title: "Load profile",
    text: "How much electricity you use at each hour of a typical day. Build it from a preset, from time blocks or hour by hour.",
  },
  loadShape: { title: "Shape", text: "A typical daily pattern of use. It sets when electricity is used, not how much." },
  dailyTotal: { title: "Daily total", text: "Electricity used in one day. Divide a monthly bill in kWh by the days in that month." },
  timeBlocks: {
    title: "Time blocks",
    text: "Each block is a constant power from its start hour to its end hour. Hours outside every block are 0. If blocks overlap, the lower one in the list is used.",
  },
  hourlyLoad: { title: "Hourly values", text: "Average power used during each hour, in kW. 1 kW for one hour is 1 kWh." },
  seasonalScale: {
    title: "Seasonal scale factors",
    text: "Multiplies the daily profile in each month. 1.0 is no change, 1.2 is 20% more use and 0.8 is 20% less.",
  },
  loadChart: {
    title: "Daily load profile",
    text: "Your use at each hour, before seasonal factors. Total is the energy used in a day and Peak is the highest hourly power.",
  },

  // ---- Battery: lib/battery.ts
  batteryChemistry: {
    title: "Chemistry",
    text: "The battery type. Choosing one fills in typical depth of discharge, efficiency and cycle values, which you can change.",
  },
  depthOfDischarge: {
    title: "Depth of discharge",
    text: "Share of the battery's capacity you can use before recharging. At 90%, a 10 kWh battery gives 9 kWh.",
  },
  roundTripEfficiency: {
    title: "Round-trip efficiency",
    text: "Share of the energy put into the battery that you get back out. The rest is lost as heat.",
  },
  cycleWarranty: {
    title: "Cycle warranty",
    text: "Number of full charge and discharge cycles the battery is warranted for. It is used to calculate LCOS.",
  },
  cRate: {
    title: "C-rate",
    text: "How fast the battery can charge or discharge compared with its size. At 0.5, a 10 kWh battery can deliver 5 kW.",
  },
  batteryCost: { title: "Battery cost", text: "Price for each kWh of total battery capacity, not usable capacity. Include installation if you want it in the payback." },
  maxSweep: {
    title: "Max size to sweep",
    text: "Largest battery to test. The app tries every size from 0 up to this one, in 0.5 kWh steps.",
  },
  buyPrice: { title: "Buy price", text: "What you pay for each kWh from the grid. The battery saves money by avoiding these purchases." },
  batteryFeedIn: {
    title: "Feed-in tariff",
    text: "What you are paid for each kWh sent to the grid. Energy stored in the battery is not sold, so this reduces the saving.",
  },
  batterySource: { title: "Generation source", text: "Which solar result to use: the last calculation on the Simple Cal tab or on the Advanced Cal tab." },
  solarLoadPreview: {
    title: "Solar & load preview",
    text: "Compares solar output with your use at each hour, before adding a battery. Where solar is higher there is energy to store.",
  },
  excessSolar: {
    title: "Excess solar",
    text: "Solar energy you cannot use at the moment it is made, added up over the selected month, or over a year of average days when Avg is selected.",
  },
  deficit: {
    title: "Deficit",
    text: "Electricity you need when solar is not enough, added up over the selected month, or over a year of average days when Avg is selected.",
  },
  previewSelfSufficiency: {
    title: "Self-sufficiency without a battery",
    text: "Share of your electricity use covered directly by solar as it is made.",
  },
  genLoadRatio: {
    title: "Solar / load ratio",
    text: "Solar energy ÷ electricity used. Above 1 means solar makes more than you use overall, though not always at the right time.",
  },
  annualExcess: { title: "Annual excess", text: "Solar energy left over in a full year, calculated month by month. A battery can store part of it." },
  annualDeficit: {
    title: "Annual deficit",
    text: "Electricity needed from a battery or the grid in a full year, calculated month by month.",
  },
  batteryRecommendation: {
    title: "Recommended size",
    text: "The size after which each extra kWh of battery adds less than 1 percentage point of self-sufficiency. It is based on energy, not on the fastest payback.",
  },
  selfSufficiency: {
    title: "Self-sufficiency",
    text: "Share of your electricity use that does not come from the grid. 100% would mean buying nothing.",
  },
  batterySelfConsumption: {
    title: "Self-consumption",
    text: "Share of your solar energy that is not sent to the grid: used directly or put into the battery. It includes battery losses.",
  },
  batteryPayback: {
    title: "Simple payback",
    text: "Battery cost ÷ yearly saving. The saving is grid purchases avoided minus feed-in income lost. It ignores battery ageing and price changes.",
  },
  lcos: {
    title: "LCOS (levelized cost of storage)",
    text: "Battery cost for each kWh stored over its life: cost per kWh ÷ (depth of discharge × cycles). It leaves out efficiency losses and the cost of charging.",
  },
  batterySweepChart: {
    title: "Battery size optimization",
    text: "Self-sufficiency and yearly saving for every size tested. The gains flatten as the battery gets bigger.",
  },
  sweepTable: {
    title: "Full sweep table",
    text: "Every battery size tested. Import and Export are yearly kWh from and to the grid, Saving is per year and Payback is in years. ★ marks the recommended size.",
  },
  batteryImportChart: {
    title: "Monthly grid import",
    text: "Electricity bought from the grid each month, without a battery and with the recommended one.",
  },

  // ---- Financial: lib/financial.ts, lib/capex.ts, lib/opex.ts
  capex: {
    title: "CAPEX (capital cost)",
    text: "One-time cost to buy and build the system. Applying the estimate fills in System cost.",
  },
  opex: {
    title: "OPEX (running cost)",
    text: "Yearly cost to operate and maintain the system. Applying the estimate fills in O&M.",
  },
  costSystemType: { title: "System type", text: "Loads typical costs for a rooftop, ground-mounted or floating system." },
  costScale: { title: "Scale", text: "Loads typical rates for a project of this size. Larger projects usually cost less per unit of power." },
  currencyMultiplier: {
    title: "Currency multiplier",
    text: "Converts the USD estimate when you apply it. Keep 1 for USD, or enter how much 1 USD is worth in your currency. Use the same currency for every price.",
  },
  capexRates: {
    title: "Cost rates",
    text: "Cost of each item per watt of panel power ($/Wp). Change any rate to match your quotes. Engineering & commissioning is a percentage of the subtotal, and contingency covers unexpected costs.",
  },
  opexRates: {
    title: "Yearly cost rates",
    text: "Yearly cost of each item per kWp installed. Items marked ◆ do not strictly scale with system size, so check them for small systems.",
  },
  projectInputs: { title: "Project inputs", text: "Costs, prices and assumptions used to work out the returns. Use one currency throughout." },
  financialSource: {
    title: "Generation source",
    text: "Which yearly energy to use. P50 is the expected yield, P90 is a cautious one, and Advanced Cal uses the Advanced Cal tab's result.",
  },
  systemCost: { title: "System cost", text: "Full price of the installed system before any subsidy." },
  subsidy: { title: "Subsidy", text: "Grants or rebates that reduce the price. Subtracted from System cost at the start." },
  electricityTariff: {
    title: "Electricity tariff",
    text: "Value of each kWh your system makes, usually the price you pay the grid. All output earns this rate unless self-consumption is modelled.",
  },
  tariffEscalation: { title: "Tariff escalation", text: "How much the electricity price is expected to rise each year." },
  degradation: {
    title: "Panel degradation",
    text: "How much output falls each year as panels age. About 0.5% per year is typical.",
  },
  discountRate: {
    title: "Discount rate",
    text: "Yearly return you could earn elsewhere, or your cost of borrowing. Future money is reduced by this rate in NPV and LCOE.",
  },
  omCost: {
    title: "O&M cost",
    text: "Yearly operation and maintenance cost for each kWp installed. The model raises it by 2.5% every year.",
  },
  lifetime: { title: "Project lifetime", text: "Number of years to include. Panels often carry a 25-year performance warranty." },
  modelSelfConsumption: {
    title: "Model self-consumption",
    text: "Splits your solar energy using the load profile. Energy used on site earns the electricity tariff, and the rest earns the feed-in tariff.",
  },
  financialFeedIn: {
    title: "Feed-in tariff",
    text: "What you are paid for each kWh sent to the grid. The model keeps it constant every year.",
  },
  financialPayback: {
    title: "Simple payback",
    text: "Years until total net income covers the cost after subsidy. It does not discount future money.",
  },
  npv: {
    title: "NPV (net present value)",
    text: "Total profit over the project lifetime in today's money, after the initial cost. Above 0 means it earns more than the discount rate.",
  },
  irr: {
    title: "IRR (internal rate of return)",
    text: "The project's average yearly return. It is worthwhile when this is higher than your discount rate.",
  },
  lcoe: {
    title: "LCOE (levelized cost of energy)",
    text: "Average lifetime cost of each kWh produced, with costs and energy both discounted. Compare it with your electricity tariff.",
  },
  cashflowChart: {
    title: "Cumulative cashflow",
    text: "Running total of money in and out. It starts at minus the net cost and crosses zero at payback.",
  },
  cashflowTable: {
    title: "Cashflow table",
    text: "Energy, price, revenue and O&M for each year. Net is revenue minus O&M, and Cumulative is the running total including the initial cost.",
  },
  energyBalance: {
    title: "Energy balance",
    text: "Where your solar energy goes and where your electricity comes from, hour by hour, without a battery.",
  },
  annualLoad: { title: "Annual load", text: "Electricity you use in a year, from the Load tab, including seasonal factors." },
  pvGeneration: { title: "PV generation", text: "Solar energy produced in a year." },
  selfConsumed: { title: "Self-consumed", text: "Solar energy used on site at the moment it is made." },
  gridImport: { title: "Grid import", text: "Electricity bought from the grid because solar was not enough." },
  exported: { title: "Exported", text: "Solar energy sent to the grid because it was not needed on site." },
  selfConsumption: { title: "Self-consumption", text: "Share of your solar energy used on site: self-consumed ÷ PV generation." },
});

export type DefinitionId = keyof typeof DEFINITIONS;
