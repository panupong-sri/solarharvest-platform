# SolarHarvest

**Explore where solar power is cheap, estimate what a roof or solar farm would produce, design it with real equipment, and work out its battery and returns.**

[Open SolarHarvest](https://solarharvest-platform.vercel.app) · [Wiki](https://github.com/panupong-sri/solarharvest-platform/wiki) · [Run it locally](#run-it-locally)

[![SolarHarvest home page, with Simple Cal, Advanced Cal, Battery, Financial and Wiki](docs/atlas.png)](https://solarharvest-platform.vercel.app)

SolarHarvest is a free, open-source web platform for learning about solar power and planning early designs. It joins an interactive
data atlas, a quick yield calculator based on [PVGIS](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en)
weather data, a detailed simulator built on [pvlib](https://pvlib-python.readthedocs.io/), and battery and finance models.
It is for students, engineers, homeowners and anyone curious about solar. You need no account, and your designs stay in your browser.

The results are planning estimates: see [Accuracy](#accuracy).

## Solar Atlas

The home page tells the story of solar power in five interactive chapters, from the world map down to one panel.

[![World map of solar capacity factor, with the average at each latitude](docs/atlas-world.png)](https://solarharvest-platform.vercel.app/#world)

| Chapter | The question it answers |
|---|---|
| **World** | Where is it sunny, and does sunny always mean cheap? |
| **Thailand** | How do the 77 provinces compare? |
| **Sun lab** | How do angle, season and weather change what one panel makes, in any of 19 places? |
| **Arrangements** | Fixed, East-West or tracking: which is best per panel, and which per hectare? |
| **Types** | Solar farm, floating or rooftop: what does each one gain and cost? |

[![Sun lab: the sun's path over Bangkok and the best angle finder](docs/sun-lab.png)](https://solarharvest-platform.vercel.app/#sun-lab)

Every data source and assumption is listed at the end of the page.

## Key features

### Simple Cal: a yield estimate in a few steps

![Simple Cal results: yearly energy, performance and monthly generation](docs/simple.png)

- Yearly, monthly and hourly energy from PVGIS satellite and weather data, for almost any place
- Solar farm, rooftop or floating, with fixed panels or trackers, and a search for the best angles
- P50, P75 and P90 yields when several years are used
- Shading from hills and mountains on the horizon
- Export to CSV and Excel

### Advanced Cal: design with real equipment

![Advanced Cal: 3D view of the panels and wiring, with the live I-V curve](docs/advanced-3d.jpg)

- **Equipment database:** more than 21,000 modules and 3,000 inverters from the CEC lists, or your own datasheet
- **Recommendations:** pick a module and see inverters that fit, or the other way round
- **String designer:** checks string voltage when cold and hot, and the DC/AC ratio
- **Hourly simulation** of a typical year with pvlib, with inverter clipping and a loss breakdown
- **3D view:** follow the wiring from module to grid, play the day, and watch the inverter move along the I-V curve

### Start from land, or from a size

- **Polygon:** trace a roof or field on the map. Panels are placed inside the outline, and you see how many kWp fit.
- **Single point:** enter a system size, and see about how much land it needs.
- **Row spacing:** choose a shading limit, shade-free hours, or the most energy from the site.

### Load and Battery

- Build an hourly load profile from a preset or your own numbers
- Find the battery size where more storage stops being worth it
- Compare lithium and lead-acid: self-sufficiency, payback and the cost of stored energy (LCOS)

### Financial

![Financial results: payback, NPV, IRR, LCOE and cumulative cash flow](docs/financial.png)

- NPV, IRR, LCOE and payback, with the cash flow of every year
- Build cost (CAPEX) and running cost (OPEX) estimates for rooftop, ground and floating systems
- Income split between energy you use and energy you sell

### Wiki

26 articles explain the physics and economics behind each number. Read them
[in the app](https://solarharvest-platform.vercel.app/wiki), where the figures are interactive, or on the
[GitHub Wiki](https://github.com/panupong-sri/solarharvest-platform/wiki).

## Built with

- **Web:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, three.js, Chart.js, D3 and Leaflet
- **API:** Python, Flask 3, pvlib 0.15, NREL PySAM, NumPy, SciPy and pandas
- **Hosting:** one Vercel project for both

## How it works

```
Browser (Next.js, TypeScript)            API (Flask, pvlib)
  site map, forms, charts        ──────▶   /calculate  PVGIS hourly yield
  panel placement  lib/sitePlan.ts         /optimize   best tilt and azimuth
  row pitch        lib/rowShading.ts
  battery and finance models               /simulate   pvlib ModelChain
  2D plan (SVG), 3D (three.js)             /equipment  CEC database, datasheet fit
  saved profiles (localStorage)            /export     Excel report
```

The API keeps no user data. Saved profiles and custom equipment stay in the
visitor's browser.

## Run it locally

You need Node.js 22 (22.12 or newer) and Python 3.11 or newer.

**One click:** open `Start SolarHarvest.command` (macOS) or `Start SolarHarvest.bat`
(Windows). The first run installs everything.

**By hand:**

```bash
npm install
cp .env.example .env.local

cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env
cd ..

npm run dev:all     # web on http://localhost:3001, API on http://localhost:8081
```

On Windows the Python path is `.venv\Scripts\python`, so start the API with
`cd backend` and `.venv\Scripts\python run.py`, and the web app with `npm run dev`.

**Satellite map:** create a free key at [cloud.maptiler.com](https://cloud.maptiler.com) and set it as
`NEXT_PUBLIC_MAPTILER_KEY` in `.env.local`. In the key's settings, allow only your own site's address. The free plan
covers non-commercial sites and pauses at its monthly limit. Without a key, visitors enter coordinates instead.

**Refresh the Atlas data:** `cd backend` and run
`.venv/bin/python scripts/build_atlas.py sites --fresh`. Replace `sites` with `world` (about 25 minutes),
`thailand` or `finance` for the maps. Run `compare` after `sites`, or after changing `lib/atlas/engine.ts`: it pre-runs
every place for the last two chapters and needs Node. Everything is written to `public/atlas/`.

**GitHub Wiki:** its pages are made from `components/wiki/`, so change the text there. Then clone
`https://github.com/panupong-sri/solarharvest-platform.wiki.git`, run `npm run wiki -- <that folder>`, and commit and push from that folder.
The pictures in its `images/` folder are screenshots: replace them by hand when a figure changes.

**After changing npm packages:** run `npm run licenses` to rebuild `public/licenses.txt`.

**Checks:** `npm run lint`, `npm test`, `npm run build`, and in `backend/`
`.venv/bin/python -m pytest`.

## Deploy for free

Everything runs in one Vercel project. `vercel.json` defines two services: the Next.js site, and the Flask API under
`/api`. Vercel Services is in beta.

1. Push this folder to its own GitHub repository.
2. In Vercel, choose Add New → Project and select the repository. Keep the project root and the detected settings.
3. Add the environment variable `NEXT_PUBLIC_MAPTILER_KEY` with your MapTiler key, then deploy. Don't set
   `NEXT_PUBLIC_API_BASE_URL`: the site uses `/api` by itself.
4. In Settings → Functions, choose a European region such as Frankfurt, close to the PVGIS servers.
5. In MapTiler, limit the key to your Vercel address and `localhost`. The key is visible in the browser.

Every push to `main` updates the live site. Other branches get their own test address.

The Python packages take more than 500 MB, so the API relies on Vercel's large functions beta, which is on by default
for new projects. The free plan is for non-commercial use. The first calculation after a quiet spell takes a few
seconds longer.

## Accuracy

- Yield depends on PVGIS coverage and its weather data.
- The panel count is a planning estimate. It respects the setback, row pitch and
  outline you enter, but not obstacles, shading objects or structural limits.
- With a polygon, the yield includes shading between rows (direct light only). E-W pairs
  and dual-axis trackers are not covered.
- The 3D view shows a sample of up to 30 modules, not the full site.

## Credits and terms

**Platform:** designed and developed by [Panupong Srisuthankul](https://github.com/panupong-sri). © 2026, [MIT License](LICENSE).

**Simulation engine:** [pvlib python](https://pvlib-python.readthedocs.io/). Anderson, K., Hansen, C., Holmgren, W., Jensen, A.,
Mikofski, M., & Driesse, A. (2023). *pvlib python: 2023 project update.* Journal of Open Source Software, 8(92), 5994.
[doi:10.21105/joss.05994](https://doi.org/10.21105/joss.05994)

**Solar data:** data and calculations based on
[PVGIS](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en)
– © European Union, Joint Research Centre.

**Equipment database:** [CEC module and inverter lists, through SAM](https://github.com/NREL/SAM).

**Atlas:** its [Sources chapter](https://solarharvest-platform.vercel.app/#sources) lists every data source, its terms, what was
changed and every assumption.

Licences of the software and typefaces are in `public/licenses.txt`.

If you publish your own copy:

- Keep the credits above, including the platform developer's copyright and licence, and the ones in the footer, the Excel report and the Sources chapter.
- MapTiler's free plan is for non-commercial sites only. Keep its credit and logo on the map.
- PVGIS allows 30 calls a second and no calls from the browser. The API and the Atlas script respect both.
