# India Sustainable Mobility Dashboard

Static web dashboard (MapLibre GL + deck.gl, no build step; street-level CARTO vector basemaps) on India's transport transition: Vahan EV registrations, BEE public charging stations, highways and rail, 2030 scenarios, CO₂ avoided, evidence from WRI India / CEEW / ITDP, methodology and data sources. Content pages use a WRI India-style editorial look; the map is an Uber-style light street map (dark and colour basemaps optional) with 3D hexagons.

- `docs/` is the site. GitHub Actions (`.github/workflows/deploy.yml`) publishes it to GitHub Pages on every push to `main` (Settings → Pages → Source: GitHub Actions).
- `pipeline/build_data.py` rebuilds `docs/data/` from:
  - Vahan monthly state panel (`data/panel.csv` from github.com/niranjan6030/ev-policy-impact)
  - BEE charging stations (`backend/data/stations.json` from github.com/shrinivas-sn/ev-charging-stations-api)
  - Natural Earth 1:10m roads, railroads, populated places
  - State and district boundaries: INDIA_DISTRICTS.geojson from https://github.com/datta07/INDIAN-SHAPEFILES

```
pip install -r pipeline/requirements.txt
python pipeline/build_data.py --vahan panel.csv --stations stations.json --ne <natural-earth-dir> --geo <boundaries-dir> --out docs/data
# Vahan state x vehicle-category Excel exports (2019 onwards) -> vahan.json, with buses and goods by state
python pipeline/build_vahan_xlsx.py --xlsx pipeline/sources/vahan_xlsx --old docs/data/vahan.json --out docs/data/vahan.json --csv pipeline/sources/vahan_state_category.csv --partial 2026 --asof "23 Dec 2026"
# charging gaps (gaps.geojson, gaps.json, district gap stats) and metro lines (metro.geojson)
python pipeline/build_extras.py --data docs/data --metro <metro-orientation-india>/out/cache
python pipeline/build_ascent_cities.py --fetch   # all ASCENT cities and towns -> docs/data/ascent_cities.json
```

Map: OpenFreeMap basemaps (CARTO fallback; basemap national borders hidden), Overture buildings via PMTiles (vendor/pmtiles), AWS terrain tiles in 3D.

Pages: Map (year slider with play, shareable links via "Copy link"), Compare states, Charging gaps, EV cost calculator, Policies, Scenarios (incl. PM2.5/NOx avoided), State report card (`#/report?s=Kerala`, print to PDF), What works, Methodology, Sources. Policy, fuel-price and emission-factor tables live in `docs/js/extra.js` and `docs/js/model.js` with their sources.

Run locally: `cd docs && python -m http.server` and open http://localhost:8000.

## Vahan refresh

`.github/workflows/vahan-refresh.yml` pulls EV and all-fuel registrations for 2W, 3W, cars, buses and goods vehicles from the Vahan dashboard on the 2nd of every month and commits `pipeline/sources/vahan_panel.csv`. Vahan does not accept connections from GitHub-hosted runners (Dec 2026), so the job only works on a self-hosted runner in India: register one and set the repository variable `VAHAN_RUNNER` to its label. Until then buses and trucks use India totals.

## Ask AI (free, Cloudflare Workers AI)

`worker/` is a Cloudflare Worker that answers questions about the dashboard using a free Workers AI
model (no API key; it uses the `AI` binding). The dashboard sends the question plus a text summary of
its own data (`docs/js/assistant.js`), and the Worker tells the model to answer only from it.

Deploy (no command line): Cloudflare dashboard → Workers & Pages → Create application → Import a
repository → this repo. Project name `mobility-ai`, root directory `worker`, build command empty,
deploy command `npx wrangler deploy`. Then put the Worker address (`https://mobility-ai.<subdomain>.workers.dev`)
in `<meta name="ai-endpoint">` in `docs/index.html`; until then the Ask AI button stays hidden.
Test a deployed Worker before publishing with `?ai=<worker address>` on the dashboard URL.
Free plan: 10,000 Neurons a day (roughly 100 questions), reset 00:00 UTC.
