"""Charging gap analysis and metro lines for the dashboard.

  python pipeline/build_extras.py --data docs/data --metro <folder with metro-orientation-india out/cache/*.json>

Writes into --data:
  gaps.geojson     highway pieces (~5 km) with d = km to the nearest fast DC charger (>= 50 kW) and
                   d2 = km to the nearest DC charger of any power
  gaps.json        summary: corridor coverage, longest uncovered stretches, district priority ranking
  metro.geojson    metro route lines (OSM route relations, ODbL) and stations for six cities
and adds a "gap" property [corridor_km, uncovered_km, fast_stations] to districts.geojson.

Distances use a sinusoidal projection centred on 80°E (km), accurate to a few percent over India.
Guideline used for coverage: MoP charging infrastructure guidelines, public charging at least every
25 km on both sides of highways and fast chargers for long-range and heavy vehicles every 100 km.
"""
import argparse, json, math, os, glob, collections
from shapely.geometry import shape, Point, LineString, mapping
from shapely.strtree import STRtree

ap = argparse.ArgumentParser()
ap.add_argument("--data", required=True)
ap.add_argument("--metro", required=True)
A = ap.parse_args()
P = lambda *x: os.path.join(A.data, *x)


def proj(lon, lat):
    return ((lon - 80.0) * 111.32 * math.cos(math.radians(lat)), lat * 110.57)


stations = json.load(open(P("stations.json")))
rows = stations["rows"]
fast = [proj(r[1], r[0]) for r in rows if r[2] >= 50]
dcany = [proj(r[1], r[0]) for r in rows if r[4] == 1]
fast_tree = STRtree([Point(*p) for p in fast])
dc_tree = STRtree([Point(*p) for p in dcany])
fast_pts = [Point(*p) for p in fast]
dc_pts = [Point(*p) for p in dcany]


def nearest_km(tree, pts, xy):
    i = tree.nearest(Point(*xy))
    return pts[i].distance(Point(*xy))


dgeo = json.load(open(P("districts.geojson")))
dshapes = [(f["properties"], shape(f["geometry"])) for f in dgeo["features"]]
dtree = STRtree([g for _, g in dshapes])


def district_of(lon, lat):
    pt = Point(lon, lat)
    for i in dtree.query(pt):
        if dshapes[i][1].contains(pt):
            return dshapes[i][0]
    return None


cities = json.load(open(P("cities.json")))
cxy = [proj(c[2], c[1]) for c in cities]


def nearest_city(lon, lat):
    x, y = proj(lon, lat)
    best = min(range(len(cities)), key=lambda i: (cxy[i][0] - x) ** 2 + (cxy[i][1] - y) ** 2)
    return cities[best][0], math.dist(cxy[best], (x, y)), cities[best][3]


roads = json.load(open(P("roads.geojson")))
STEP = 5.0  # km
pieces, stretches = [], []
dist_stats = collections.defaultdict(lambda: [0.0, 0.0])
tot_km = cov25 = cov50 = 0.0
for f in roads["features"]:
    g = shape(f["geometry"])
    parts = list(g.geoms) if g.geom_type == "MultiLineString" else [g]
    for line in parts:
        coords = list(line.coords)
        pl = LineString([proj(*c) for c in coords])
        n = max(1, int(pl.length // STEP))
        run = []
        for k in range(n):
            a, b = pl.interpolate(k * pl.length / n), pl.interpolate((k + 1) * pl.length / n)
            mid = pl.interpolate((k + 0.5) * pl.length / n)
            seg_km = pl.length / n
            # back to lon/lat
            def inv(p):
                lat = p.y / 110.57
                return (p.x / (111.32 * math.cos(math.radians(lat))) + 80.0, lat)
            la, lb, lm = inv(a), inv(b), inv(mid)
            d = nearest_km(fast_tree, fast_pts, (mid.x, mid.y))
            d2 = nearest_km(dc_tree, dc_pts, (mid.x, mid.y))
            pieces.append({"type": "Feature", "properties": {"d": round(d, 1), "d2": round(d2, 1), "t": f["properties"]["t"]},
                           "geometry": {"type": "LineString", "coordinates": [[round(la[0], 3), round(la[1], 3)], [round(lb[0], 3), round(lb[1], 3)]]}})
            tot_km += seg_km
            cov25 += seg_km if d <= 25 else 0
            cov50 += seg_km if d <= 50 else 0
            dp = district_of(*lm)
            if dp:
                dist_stats[dp["id"]][0] += seg_km
                if d > 25:
                    dist_stats[dp["id"]][1] += seg_km
            if d > 50:
                run.append((lm, seg_km, d))
            if (d <= 50 or k == n - 1) and run:
                km = sum(r[1] for r in run)
                if km >= 20:
                    s, e, m = run[0][0], run[-1][0], run[len(run) // 2][0]
                    dm = district_of(*m)
                    nc = nearest_city(*m)
                    stretches.append({"km": round(km), "max_gap_km": round(max(r[2] for r in run)),
                                      "near": nc[0], "near_km": round(nc[1]),
                                      "district": dm["d"] if dm else "", "state": dm["st"] if dm else "",
                                      "center": [round(m[0], 3), round(m[1], 3)], "expressway": f["properties"]["x"] == 1})
                run = []

with open(P("gaps.geojson"), "w") as fh:
    json.dump({"type": "FeatureCollection", "features": pieces}, fh, separators=(",", ":"))

# district priority
fast_by_d = collections.Counter(r[7] for r in rows if r[2] >= 50)
for p, _ in dshapes:
    cs = dist_stats.get(p["id"], [0, 0])
    p["gap"] = [round(cs[0]), round(cs[1]), fast_by_d.get(p["id"], 0)]
for f, (p, _) in zip(dgeo["features"], dshapes):
    f["properties"] = p
with open(P("districts.geojson"), "w") as fh:
    json.dump(dgeo, fh, separators=(",", ":"))


def pct_rank(vals):
    s = sorted(vals)
    return [s.index(v) / max(1, len(s) - 1) for v in vals]


props = [p for p, _ in dshapes]
unc = pct_rank([p["gap"][1] for p in props])
dens = pct_rank([(p["ev"][2] / p["area"] * 1000) if p["area"] else 0 for p in props])
city_big = {p["id"]: 0 for p in props}
for c in cities:
    dp = district_of(c[2], c[1])
    if dp:
        city_big[dp["id"]] = max(city_big[dp["id"]], c[3])
cityr = pct_rank([city_big[p["id"]] for p in props])
prio = []
for i, p in enumerate(props):
    # more uncovered corridor, fewer fast chargers per km², bigger city = higher priority
    score = 0.5 * unc[i] + 0.3 * (1 - dens[i]) + 0.2 * cityr[i]
    prio.append({"id": p["id"], "d": p["d"], "st": p["st"], "score": round(100 * score, 1),
                 "corridor_km": p["gap"][0], "uncovered_km": p["gap"][1], "fast": p["gap"][2], "stations": p["ev"][0]})
prio.sort(key=lambda x: -x["score"])
stretches.sort(key=lambda s: -s["km"])
summary = {"corridor_km": round(tot_km), "n_stretches": len(stretches), "within25_pct": round(100 * cov25 / tot_km, 1), "within50_pct": round(100 * cov50 / tot_km, 1),
           "stretches": stretches[:40] + [x for x in stretches[40:] if x["near_km"] <= 150][:60], "priority": prio[:60], "score_by_id": {p["id"]: x for x, p in [(next(q["score"] for q in prio if q["id"] == p["id"]), p) for p in props]}}
with open(P("gaps.json"), "w") as fh:
    json.dump(summary, fh, separators=(",", ":"))
print("corridor km", round(tot_km), "within 25 km of fast DC", summary["within25_pct"], "% within 50", summary["within50_pct"], "%", "stretches", len(stretches))

# ---------------------------------------------------------------- metro
feats, seen_st = [], set()
for fn in sorted(glob.glob(os.path.join(A.metro, "*.json"))):
    city = os.path.basename(fn)[:-5].title()
    for rel in json.load(open(fn))["elements"]:
        if rel.get("type") != "relation":
            continue
        t = rel.get("tags", {})
        lines = [[[round(q["lon"], 5), round(q["lat"], 5)] for q in m["geometry"]] for m in rel["members"] if m["type"] == "way" and m.get("geometry")]
        if not lines:
            continue
        feats.append({"type": "Feature", "properties": {"kind": "line", "city": city, "name": t.get("name", ""), "ref": t.get("ref", ""), "colour": t.get("colour", "#e11d48"), "network": t.get("network", "")},
                      "geometry": {"type": "MultiLineString", "coordinates": lines}})
        for m in rel["members"]:
            if m["type"] == "node" and m.get("role", "").startswith("stop") and "lat" in m:
                k = (round(m["lat"], 4), round(m["lon"], 4))
                if k not in seen_st:
                    seen_st.add(k)
                    feats.append({"type": "Feature", "properties": {"kind": "station", "city": city}, "geometry": {"type": "Point", "coordinates": [round(m["lon"], 5), round(m["lat"], 5)]}})
with open(P("metro.geojson"), "w") as fh:
    json.dump({"type": "FeatureCollection", "features": feats, "attribution": "© OpenStreetMap contributors (ODbL), via ananya-fml/metro-orientation-india (Overpass, June 2026)"}, fh, separators=(",", ":"))
print("metro features", len(feats), "stations", len(seen_st))
