# India Sustainable Mobility Dashboard

Static web dashboard (Leaflet, no build step) on India's transport transition: Vahan EV registrations, BEE public charging stations, highways and rail, 2030 scenarios, CO₂ avoided, evidence from WRI India / CEEW / ITDP, methodology and data sources. UI and styling follow the India Agrivoltaics Dashboard.

- `docs/` is the site. GitHub Actions (`.github/workflows/deploy.yml`) publishes it to GitHub Pages on every push to `main` (Settings → Pages → Source: GitHub Actions).
- `pipeline/build_data.py` rebuilds `docs/data/` from:
  - Vahan monthly state panel (`data/panel.csv` from github.com/niranjan6030/ev-policy-impact)
  - BEE charging stations (`backend/data/stations.json` from github.com/shrinivas-sn/ev-charging-stations-api)
  - Natural Earth 1:10m roads, railroads, populated places
  - State and district boundaries from the India Agrivoltaics Dashboard

```
pip install -r pipeline/requirements.txt
python pipeline/build_data.py --vahan panel.csv --stations stations.json --ne <natural-earth-dir> --geo <boundaries-dir> --out docs/data
```

Run locally: `cd docs && python -m http.server` and open http://localhost:8000.
