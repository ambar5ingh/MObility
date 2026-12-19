"""Builds docs/data/*.json for the India Sustainable Mobility Dashboard.

Inputs (paths passed on the command line, see README):
  --vahan     panel.csv : monthly Vahan EV + total registrations by state and segment
  --stations  stations.json : BEE public charging stations (parsed by ev-charging-stations-api)
  --ne        folder with Natural Earth ne_10m_roads / ne_10m_railroads / ne_10m_populated_places_simple
  --geo       folder with states.geojson, districts.geojson, districts.json (district boundaries from github.com/datta07/INDIAN-SHAPEFILES)
"""
import argparse, csv, json, os, collections
from shapely.geometry import shape, Point, mapping
from shapely.ops import unary_union
from shapely.strtree import STRtree

ap = argparse.ArgumentParser()
for a in ("vahan", "stations", "ne", "geo", "out"):
    ap.add_argument("--" + a, required=True)
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)

def dump(name, obj):
    p = os.path.join(A.out, name)
    with open(p, "w") as f:
        json.dump(obj, f, separators=(",", ":"))
    print(name, os.path.getsize(p))

def rnd(geom, nd=3):
    def r(c):
        if isinstance(c[0], (int, float)):
            return [round(c[0], nd), round(c[1], nd)]
        return [r(x) for x in c]
    g = mapping(geom)
    return {"type": g["type"], "coordinates": r(g["coordinates"])}

# ------------------------------------------------------------------ boundaries
states = json.load(open(os.path.join(A.geo, "states.geojson")))
dgeo = json.load(open(os.path.join(A.geo, "districts.geojson")))
dmeta = {d["id"]: d for d in json.load(open(os.path.join(A.geo, "districts.json")))}
for f in dgeo["features"]:
    m = dmeta[f["properties"]["id"]]
    f["properties"] = {"id": m["id"], "st": m["st"], "d": m["d"], "area": m["area"]}
st_shapes = [(f["properties"]["state"], shape(f["geometry"])) for f in states["features"]]
d_shapes = [(f["properties"], shape(f["geometry"])) for f in dgeo["features"]]
india = unary_union([g for _, g in st_shapes]).buffer(0.02)
# state areas (km2) from district areas
st_area = collections.Counter()
for p, _ in d_shapes:
    st_area[p["st"].lower()] += p["area"]

# ------------------------------------------------------------------ Vahan
VAHAN2GEO = {
    "ANDAMAN & NICOBAR ISLAND": "Andaman And Nicobar Islands",
    "JAMMU AND KASHMIR": "Jammu And Kashmir",
    "UT OF DNH AND DD": "Dadra & Nagar Haveli & Daman & Diu",
}
geo_names = {n.lower(): n for n, _ in st_shapes}
def vname(v):
    if v in VAHAN2GEO:
        return VAHAN2GEO[v]
    return geo_names[v.lower()]
SEG = {"TWO_WHEELER": 0, "THREE_WHEELER": 1, "CAR_PASSENGER": 2, "BUS": 3, "GOODS": 4}
seen = set()
vy = collections.defaultdict(lambda: collections.defaultdict(lambda: [0] * 10))
vm = collections.defaultdict(lambda: [0] * 10)  # national monthly
for r in csv.DictReader(open(A.vahan)):
    s = SEG[r["vehicle_group"]]
    seen.add(s)
    n = vname(r["state"])
    y = int(r["year"])
    e, t = int(r["ev"]), int(r["total"])
    vy[n][y][2 * s] += e
    vy[n][y][2 * s + 1] += t
    m = vm[r["date"][:7]]
    m[2 * s] += e
    m[2 * s + 1] += t
years = sorted({y for n in vy for y in vy[n]})
nseg = max(seen) + 1
names = ["2w", "3w", "4w", "bus", "goods"][:nseg]
vahan = {
    "years": years,
    "cols": [p + g for g in names for p in ("e", "t")],
    "states": {n: {str(y): vy[n][y][:2 * nseg] for y in years} for n in sorted(vy)},
    "monthly": {k: vm[k][:2 * nseg] for k in sorted(vm)},
    # National electric bus and goods-vehicle registrations (Vahan, as reported by Autocar Pro,
    # Jan 2026: CY2025 e-buses 4,395 (+15%), e-LGV 10,759 (+79%), e-HGV 565 (+152%); CY2024 derived
    # from the growth rates). Used until the Vahan refresh workflow supplies state-level series.
    "national_extra": {"bus": {"2024": 3822, "2025": 4395}, "goods": {"2024": 6234, "2025": 11324}},
}
dump("vahan.json", vahan)

# ------------------------------------------------------------------ stations
raw = json.load(open(A.stations))
d_tree = STRtree([g for _, g in d_shapes])
ops = collections.Counter(s["operator"] for s in raw)
op_list = [o for o, _ in ops.most_common()]
op_idx = {o: i for i, o in enumerate(op_list)}
CLS = {"2w": 1, "3w": 2, "car": 4, "bus": 8}
out_st = []
dist_cnt = collections.defaultdict(lambda: [0, 0, 0, 0])  # stations, connectors, fast(>=50kW), car-capable
st_cnt = collections.defaultdict(lambda: [0, 0, 0, 0])
for s in raw:
    if s.get("location_quality") != "ok":
        continue
    lat, lng = s["latitude"], s["longitude"]
    pt = Point(lng, lat)
    did = 0
    for i in d_tree.query(pt):
        if d_shapes[i][1].contains(pt):
            did = d_shapes[i][0]["id"]
            break
    if not did and not india.contains(pt):
        continue
    cls = 0
    for c in s.get("vehicle_classes", []):
        cls |= CLS.get(c, 0)
    kw = s.get("max_power_kw") or 0
    dc = 1 if "DC" in (s.get("currents") or []) else 0
    out_st.append([round(lat, 5), round(lng, 5), round(kw, 1), cls, dc, op_idx[s["operator"]],
                   s.get("total_connectors", 0), did, (s.get("city") or "")[:40]])
    fast = 1 if kw >= 50 else 0
    car = 1 if cls & 4 else 0
    stn = geo_names.get((s.get("state") or "").lower())
    if did:
        stn = dmeta[did]["st"]
        c = dist_cnt[did]
        c[0] += 1; c[1] += s.get("total_connectors", 0); c[2] += fast; c[3] += car
    if stn:
        key = geo_names.get(stn.lower(), stn)
        c = st_cnt[key]
        c[0] += 1; c[1] += s.get("total_connectors", 0); c[2] += fast; c[3] += car
dump("stations.json", {"cols": ["lat", "lng", "kw", "cls", "dc", "op", "guns", "district", "city"],
                       "ops": op_list, "rows": out_st,
                       "source": "BEE EV Public Charging Stations Data till 26 Oct 2025"})
for f in dgeo["features"]:
    f["properties"]["ev"] = dist_cnt.get(f["properties"]["id"], [0, 0, 0, 0])
    f["geometry"] = rnd(shape(f["geometry"]), 3)
dump("districts.geojson", dgeo)
for f in states["features"]:
    n = f["properties"]["state"]
    f["properties"]["ev"] = st_cnt.get(n, [0, 0, 0, 0])
    f["properties"]["area"] = round(st_area.get(n.lower(), 0) or st_area.get(n.lower().replace("and", "&"), 0))
    f["geometry"] = rnd(shape(f["geometry"]), 3)
dump("states.geojson", states)

# ------------------------------------------------------------------ roads, rail, cities
def lines(path, keep):
    d = json.load(open(path))
    feats = []
    for f in d["features"]:
        p = f["properties"]
        if not keep(p):
            continue
        g = shape(f["geometry"])
        if not g.intersects(india):
            continue
        g = g.intersection(india).simplify(0.005)
        if g.is_empty:
            continue
        feats.append({"type": "Feature", "properties": p, "geometry": rnd(g, 3)})
    return feats
roads = lines(os.path.join(A.ne, "ne_10m_roads.geojson"), lambda p: True)
for f in roads:
    p = f["properties"]
    f["properties"] = {"t": {"Major Highway": 1, "Secondary Highway": 2}.get(p.get("type"), 3),
                       "x": p.get("expressway") or 0, "n": p.get("name") or p.get("label") or ""}
dump("roads.geojson", {"type": "FeatureCollection", "features": roads})
rail = lines(os.path.join(A.ne, "ne_10m_railroads.geojson"), lambda p: True)
for f in rail:
    f["properties"] = {}
dump("rail.geojson", {"type": "FeatureCollection", "features": rail})
pp = json.load(open(os.path.join(A.ne, "ne_10m_populated_places_simple.geojson")))
cities = []
for f in pp["features"]:
    p = f["properties"]
    if p.get("adm0_a3") in ("IND",) and (p.get("pop_max") or 0) >= 300000:
        lng, lat = f["geometry"]["coordinates"]
        cities.append([p["name"], round(lat, 3), round(lng, 3), p["pop_max"]])
cities.sort(key=lambda c: -c[3])
dump("cities.json", cities)
