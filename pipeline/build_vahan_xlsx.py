"""Build docs/data/vahan.json from Vahan dashboard Excel exports.

Export settings (vahan.parivahan.gov.in/vahan4dashboard): Y-axis State, X-axis Vehicle Category, Calendar Year,
one file per year with fuel = ELECTRIC(BOV) + PURE EV ("YYYY_electric.xlsx") and one with all fuels ("YYYY_all.xlsx").

  python pipeline/build_vahan_xlsx.py --xlsx <folder> --old docs/data/vahan.json --out docs/data/vahan.json \
      --csv pipeline/sources/vahan_state_category.csv --partial 2026 --asof "23 Dec 2026"

Segments from Vahan vehicle categories:
  2W = 2WN + 2WT   3W = 3WN + 3WT (incl. e-rickshaws)   cars = LMV + LPV   bus = MPV + HPV   goods = LGV + MGV + HGV
Years before the first Excel year are kept from --old for 2W, 3W and cars (bus and goods set to 0 there).
"""
import argparse, glob, json, os, re, csv
import openpyxl

SEG = {"2w": ["2WN", "2WT"], "3w": ["3WN", "3WT"], "4w": ["LMV", "LPV"], "bus": ["MPV", "HPV"], "goods": ["LGV", "MGV", "HGV"]}
NAMES = {"ANDAMAN & NICOBAR ISLAND": "Andaman And Nicobar Islands", "UT OF DNH AND DD": "Dadra & Nagar Haveli & Daman & Diu", "JAMMU AND KASHMIR": "Jammu And Kashmir"}

ap = argparse.ArgumentParser()
ap.add_argument("--xlsx", required=True)
ap.add_argument("--old", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--csv")
ap.add_argument("--partial", type=int, help="year that is not complete yet")
ap.add_argument("--asof", default="")
A = ap.parse_args()


def canon(s):
    s = re.sub(r"\s+", " ", str(s).replace("\xa0", " ")).strip()
    return NAMES.get(s, s.title().replace(" And ", " And "))


def read(path):
    ws = openpyxl.load_workbook(path, read_only=True).active
    rows = list(ws.iter_rows(values_only=True))
    year = int(re.search(r"\((\d{4})\)", str(rows[0][0])).group(1))
    hdr = [str(c or "").strip() for c in rows[3]]
    out = {}
    for r in rows[4:]:
        if not r[1] or not str(r[0] or "").strip().isdigit():
            continue
        out[canon(r[1])] = {hdr[i]: int(str(r[i] or 0).replace(",", "") or 0) for i in range(2, len(hdr)) if hdr[i]}
    return year, out


files = {}
for f in glob.glob(os.path.join(A.xlsx, "*.xlsx")):
    base = os.path.basename(f).lower()
    m = re.search(r"(\d{4})_(electric|all)", base)
    if not m:
        continue
    y, data = read(f)
    if y != int(m.group(1)):
        raise SystemExit(f"{f}: file says {y}, name says {m.group(1)}")
    files[(y, "e" if m.group(2) == "electric" else "t")] = data
years_x = sorted({y for y, _ in files})
for y in years_x:
    for k in "et":
        if (y, k) not in files:
            raise SystemExit(f"missing {y} {'electric' if k == 'e' else 'all'} file")
    e = sum(sum(v.values()) for v in files[(y, "e")].values())
    t = sum(sum(v.values()) for v in files[(y, "t")].values())
    if not (0 < e < 0.5 * t):
        raise SystemExit(f"{y}: electric file does not look filtered to EVs ({e} of {t})")

old = json.load(open(A.old))
cols = [p + g for g in SEG for p in ("e", "t")]
states = {}
oldidx = {c: i for i, c in enumerate(old["cols"])}
for s, ys in old["states"].items():
    for y, row in ys.items():
        if int(y) < years_x[0]:
            states.setdefault(s, {})[y] = [row[oldidx[c]] if c in oldidx else 0 for c in cols]
tidy = []
for y in years_x:
    E, T = files[(y, "e")], files[(y, "t")]
    for s in T:
        row = []
        for g, cats in SEG.items():
            ev = sum(E.get(s, {}).get(c, 0) for c in cats)
            tot = sum(T[s].get(c, 0) for c in cats)
            row += [ev, tot]
            tidy.append([y, s, g, ev, tot])
        states.setdefault(s, {})[str(y)] = row
years = sorted({int(y) for v in states.values() for y in v})
out = {"years": years, "cols": cols, "states": states, "monthly": old.get("monthly", {}),
       "partial": {"year": A.partial, "asof": A.asof} if A.partial else None,
       "source": f"Vahan dashboard, state x vehicle category exports {years_x[0]}-{years_x[-1]}; earlier years from ev-policy-impact panel"}
json.dump(out, open(A.out, "w"), separators=(",", ":"))
if A.csv:
    os.makedirs(os.path.dirname(A.csv), exist_ok=True)
    with open(A.csv, "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["year", "state", "segment", "ev_registrations", "all_registrations"])
        w.writerows(tidy)
print("years", years, "states", len(states))
