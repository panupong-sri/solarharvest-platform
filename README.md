# SolarHarvest

Estimate solar yield anywhere in the world, see how many panels fit on a roof or
field, and work out the battery size and payback.

![Panel layout inside a traced polygon](docs/layout-2d.png)

## What it does

| Tab | Purpose |
|---|---|
| **Atlas** | The landing page, with interactive data viz: world and Thailand maps of capacity factor and LCOE, a Sun lab for 19 places, then fixed vs East-West vs trackers and farm vs floating vs rooftop |
| **Simple Cal** | Annual, monthly and hourly yield from PVGIS satellite data, with P50/P90 |
| **Advanced Cal** | Full pvlib simulation with real modules and inverters from the CEC database, a string designer, a loss breakdown and inverter clipping |
| **Load** | 24-hour consumption profile |
| **Battery** | Battery size sweep with payback and LCOS |
| **Financial** | NPV, IRR, LCOE, payback, CAPEX and OPEX |
| **Wiki** | The physics and economics behind each number, with interactive figures |

On Simple Cal and Advanced Cal you choose how to select the site:

- **Single point** starts from a system size (kWp). The results show the yield and an
  estimate of the area needed.
- **Polygon** starts from the land. It places modules inside the outline, shows the 2D
  arrangement and the capacity that fits, and adds a 3D view to the results.

![3D layout shown with the results](docs/layout-3d.png)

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

**After changing npm packages:** run `npm run licenses` to rebuild `public/licenses.txt`.

**Checks:** `npm run lint`, `npm test`, `npm run build`, and in `backend/`
`.venv/bin/python -m pytest`.

## Deploy for free

The API goes on Render and the web app on Vercel. Publish this folder as its own repository first:

```bash
# Create an empty repository on GitHub, for example solarharvest-platform, then:
git remote add origin https://github.com/<your-name>/solarharvest-platform.git
git push -u origin main
```

1. **Render:** New → Blueprint → select the repository. It reads `render.yaml`.
   For `CORS_ORIGINS`, enter a placeholder such as `https://example.com`.
   Note the API address.
2. **Vercel:** Add New → Project → select the repository. Set the environment variable
   `NEXT_PUBLIC_API_BASE_URL` to the API address, without a trailing slash, and `NEXT_PUBLIC_MAPTILER_KEY` to your
   MapTiler key, then deploy.
3. **Render:** change `CORS_ORIGINS` to your Vercel address, for example
   `https://your-app.vercel.app`. Separate several addresses with commas.
4. **MapTiler:** in the key's settings, allow only your Vercel address and `localhost`. The key is visible in the browser.

Render's free plan puts the API to sleep when idle. The app wakes it when the page
opens and shows a notice if a calculation is slow.

## Accuracy

- Yield depends on PVGIS coverage and its weather data.
- The panel count is a planning estimate. It respects the setback, row pitch and
  outline you enter, but not obstacles, shading objects or structural limits.
- With a polygon, the yield includes shading between rows (direct light only). E-W pairs
  and dual-axis trackers are not covered.
- The 3D view shows a sample of up to 30 modules, not the full site.

## Credits and terms

Data and calculations based on [PVGIS](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en)
– © European Union, Joint Research Centre. Simulation by [pvlib python](https://pvlib-python.readthedocs.io/).

The **Sources** chapter at the end of the Atlas lists every data source, its terms, what we changed and every
assumption. Licences of the software and typefaces are in `public/licenses.txt`. If you publish your own copy:

- Keep the pvlib, PVGIS and equipment database credits in the footer, the PVGIS credit in the Excel report, and the Copernicus notice in the Sources chapter.
- MapTiler's free plan is for non-commercial sites only. Keep its credit and logo on the map.
- PVGIS allows 30 calls a second and no calls from the browser. The API and the Atlas script respect both.

MIT License
