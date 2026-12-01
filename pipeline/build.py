"""Fetch ORR rail data and write the tidy JSON files the dashboard reads.

    python3 pipeline/build.py            # fetch everything fresh
    python3 pipeline/build.py --cache    # reuse downloads in .cache/ (for development)

Standard library only, so it runs anywhere Python 3.10+ does, including the
weekly GitHub Action. Output goes to data/. Nothing here invents a number:
every figure is ORR's, apart from sums, shares and changes worked out from
them, which are labelled as such in the page.
"""
import argparse
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ods import read_ods  # noqa: E402
from leads import build_leads, station_year  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
CACHE = ROOT / ".cache"
API = "https://api.dataportal.orr.gov.uk/api/tables"
PORTAL = "https://dataportal.orr.gov.uk"
UA = "trAintracks-data-fetch/1.0"

# Tables pulled from the ORR API: (theme, table).
API_TABLES = [
    ("performance", "3114a"),  # PPM (old headline measure), by operator
    ("performance", "3121"),  # cancellations by Network Rail region
    ("performance", "3122"),  # cancellations by Network Rail route
    ("performance", "3124"),  # cancellations by operator, with who was responsible
    ("performance", "3130a"),  # punctuality and cancellations by station
    ("performance", "3130b"),  # ... by station and operator
    ("performance", "3130c"),  # ... by Network Rail region and route
    ("performance", "3131"),  # On Time by Network Rail region
    ("performance", "3132"),  # On Time by Network Rail route
    ("performance", "3138"),  # punctuality by time band, by operator
    ("performance", "3144a"),  # average passenger lateness, by operator
    ("performance", "3167"),  # trains planned, cancellations, Time to 3 by sub-operator
    ("performance", "3181a"),  # delay minutes per 1,000 train miles by region: all causes
    ("performance", "3181b"),  # ... caused by Network Rail
    ("performance", "3181c"),  # ... caused by train operators
    ("performance", "3182a"),  # same three, by route
    ("performance", "3182b"),
    ("performance", "3182c"),
    ("performance", "3184"),  # delay minutes by cause, by operator
    ("usage", "1214"),  # travel revenue, public vs private operators
    ("usage", "1224"),  # passenger journeys, public vs private operators
    ("usage", "1311"),  # freight moved by region
    ("usage", "1314"),  # freight moved by commodity
    ("usage", "1351"),  # freight cancellations by region
    ("usage", "1361"),  # freight cancelled or 15+ minutes late, by region
]

# Pages on the ORR data portal that link to .ods files we need. We find the
# current file link on each run because ORR changes it with each release.
ODS_PAGES = {
    "station_usage": (
        "/statistics/usage/estimates-of-station-usage/"
        "table-1415-time-series-of-passenger-entries-and-exits-and-interchanges-by-station/",
        r'href="(/media/[^"]*table-1415[^"]*\.ods)[^"]*"',
    ),
    "station_usage_detail": (
        "/statistics/usage/estimates-of-station-usage/"
        "table-1410-passenger-entries-and-exits-and-interchanges-by-station/",
        r'href="(/media/[^"]*table-1410[^"]*\.ods)[^"]*"',
    ),
}
PERIOD_DATES_PAGE = ("https://api.dataportal.orr.gov.uk/", r'href="([^"]*railway-period-dates\.ods)"')

FIRST_YEAR = 2010  # earliest financial year in any table we use (3144a)


# ---------------------------------------------------------------- fetching

def fetch(url, dest, use_cache, accept=None, tries=4):
    dest = CACHE / dest
    if use_cache and dest.exists():
        return dest.read_bytes()
    headers = {"User-Agent": UA}
    if accept:
        headers["Accept"] = accept
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=180) as r:
                body = r.read()
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(body)
            return body
        except Exception as e:  # network blips: wait and retry
            if attempt == tries - 1:
                raise RuntimeError(f"Could not fetch {url}: {e}") from e
            time.sleep(2 ** (attempt + 1))


def fetch_table(theme, table, use_cache):
    body = fetch(f"{API}/{theme}/{table}", f"api/{theme}_{table}.json", use_cache, "application/json")
    rows = json.loads(body)
    if not isinstance(rows, list) or not rows:
        raise RuntimeError(f"ORR table {table} came back empty or in an unexpected shape")
    return rows


def find_link(page_url, pattern, use_cache, name):
    html = fetch(page_url, f"pages/{name}.html", use_cache).decode("utf-8", "replace")
    m = re.search(pattern, html)
    if not m:
        raise RuntimeError(f"No download link found on {page_url}")
    link = m.group(1)
    return link if link.startswith("http") else PORTAL + link


# ---------------------------------------------------------------- periods

PERIOD_RE_LONG = re.compile(r"Apr (\d{4}) to Mar \d{4} \(Period (\d{1,2})")
PERIOD_RE_SHORT = re.compile(r"(\d{4})-\d{2} Period (\d{1,2})")


def period_index(label):
    """Turn an ORR period label into a number: 0 = April 2010 period 1."""
    m = PERIOD_RE_LONG.search(label) or PERIOD_RE_SHORT.search(label)
    if not m:
        raise ValueError(f"Unrecognised period label: {label!r}")
    year, p = int(m.group(1)), int(m.group(2))
    return (year - FIRST_YEAR) * 13 + (p - 1)


def period_key(idx):
    y = FIRST_YEAR + idx // 13
    return f"{y}-{str(y + 1)[2:]} P{idx % 13 + 1:02d}"


def fy_index(label):
    """'Apr 2023 to Mar 2024' -> 2023."""
    m = re.match(r"Apr (\d{4}) to Mar", label)
    return int(m.group(1)) if m else None


# ---------------------------------------------------------------- values

def num(v):
    """ORR uses [z] (not applicable), [x] (not available) and blanks."""
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return v
    s = str(v).strip().replace(",", "")
    if not s or s.startswith("["):
        return None
    try:
        f = float(s)
    except ValueError:
        return None
    return int(f) if f.is_integer() and "." not in s else f


def rnd(v, dp):
    return None if v is None else round(v, dp)


def slug(name):
    s = name.lower().replace("&", "and")
    s = re.sub(r"[^a-z0-9]+", "_", s)
    return s.strip("_")


def series(points, dp=None):
    """{period_index: value} -> {"s": first index, "v": [values...]} (gaps are null)."""
    pts = {k: v for k, v in points.items() if v is not None}
    if not pts:
        return None
    lo, hi = min(pts), max(pts)
    vals = [pts.get(i) for i in range(lo, hi + 1)]
    if dp is not None:
        vals = [rnd(v, dp) for v in vals]
    return {"s": lo, "v": vals}


def clean_name(s):
    return re.sub(r"\s*\[note \d+\]", "", str(s)).strip()


# ---------------------------------------------------------------- operators

NATIONAL = ["Great Britain", "England and Wales", "Scotland"]


def build_operators(t):
    names = sorted({r["operator"] for r in t["3138"]} | {r["national_or_operator"] for r in t["3124"]})
    kinds = {}
    for col in t["3114a"][0]:
        if col.startswith("franchised_"):
            kinds[col[len("franchised_"):]] = "contracted"
        elif col.startswith("open_access_"):
            kinds[col[len("open_access_"):]] = "open access"
    ops = {}
    for n in names:
        sid = slug(n)
        kind = "national" if n in NATIONAL else kinds.get(sid, "contracted")
        ops[sid] = {"id": sid, "name": n, "kind": kind, "m": {}}

    def put(sid, metric, idx, val):
        if sid in ops:
            ops[sid]["m"].setdefault(metric, {})[idx] = val

    # Punctuality bands (3138)
    bands = {
        "early": "early",
        "on_time_within_59_seconds": "on_time",
        "time_to_3": "t3",
        "time_to_15": "t15",
        "recorded_station_stops": "stops",
    }
    for r in t["3138"]:
        i = period_index(r["time_period"])
        for col, m in bands.items():
            put(slug(r["operator"]), m, i, num(r[col]))
        for col in ("on_time_within_59_seconds_maa", "time_to_3_maa", "time_to_15_maa"):
            put(slug(r["operator"]), col.replace("on_time_within_59_seconds", "on_time")
                .replace("time_to_", "t"), i, num(r[col]))

    # Cancellations with responsibility (3124)
    canc = {
        "number_of_trains_planned": "planned",
        "number_of_trains_part_cancelled": "part_canc",
        "number_of_trains_full_cancelled": "full_canc",
        "cancellation_number": "canc_score",
        "cancellations_score_by_responsibility_infrastructure_and_network_management": "cr_nr",
        "cancellations_score_by_responsibility_infrastructure_owner_external_event": "cr_nr_ext",
        "cancellations_score_by_responsibility_train_operator_fault": "cr_toc",
        "cancellations_score_by_responsibility_operator_external_event": "cr_toc_ext",
        "periodic_cancellations_percentage": "canc",
        "moving_annual_average_cancellations_percentage": "canc_maa",
    }
    for r in t["3124"]:
        i = period_index(r["time_period"])
        for col, m in canc.items():
            put(slug(r["national_or_operator"]), m, i, num(r[col]))

    # PPM (3114a): wide table, one column per operator
    for r in t["3114a"]:
        i = period_index(r["time_period"])
        for col, v in r.items():
            sid = re.sub(r"^(national|franchised|open_access|sector)_", "", col)
            put(sid, "ppm", i, num(v))

    # Average passenger lateness (3144a): wide table
    for r in t["3144a"]:
        i = period_index(r["time_period"])
        for col, v in r.items():
            sid = re.sub(r"^national_", "", col)
            put(sid, "lateness", i, num(v))

    # Delay minutes by cause (3184)
    causes = [c for c in t["3184"][0] if c not in ("time_period", "train_operating_company_name")]
    for r in t["3184"]:
        i = period_index(r["time_period"])
        for c in causes:
            put(slug(r["train_operating_company_name"]), "d_" + c, i, num(r[c]))

    # Sub-operators (3167)
    subs = {}
    for r in t["3167"]:
        sid = slug(r["operator"])
        key = r["sub_operator"]
        s = subs.setdefault(sid, {}).setdefault(key, {"name": key, "m": {}})
        i = period_index(r["time_period"])
        for col, m in (("trains_planned", "planned"), ("cancellation_percentage", "canc"),
                       ("time_to_3_percentage", "t3")):
            s["m"].setdefault(m, {})[i] = num(r[col])

    dp = {"stops": 0, "planned": 0, "part_canc": 0, "full_canc": 0, "canc_score": 1}
    out = []
    for sid, o in ops.items():
        metrics = {}
        for m, pts in o["m"].items():
            s = series(pts, dp.get(m, 2))
            if s:
                metrics[m] = s
        entry = {"id": sid, "name": o["name"], "kind": o["kind"], "m": metrics}
        if sid in subs and len(subs[sid]) > 1:
            entry["subs"] = [
                {"name": s["name"], "m": {m: series(p, 0 if m == "planned" else 2) for m, p in s["m"].items()}}
                for s in sorted(subs[sid].values(), key=lambda x: x["name"])
            ]
        out.append(entry)
    order = {"national": 0, "contracted": 1, "open access": 2}
    out.sort(key=lambda o: (order[o["kind"]], NATIONAL.index(o["name"]) if o["name"] in NATIONAL else 0, o["name"].lower()))
    return {"operators": out, "delay_causes": causes}


# ---------------------------------------------------------------- network

def wide_by_place(rows, value_re):
    """Wide tables with columns like '<place>_periodic_<unit>' and
    '<place>_moving_annual_average_<unit>'. Returns {place: {kind: {idx: v}}}."""
    out = {}
    for r in rows:
        i = period_index(r["time_period"])
        for col, v in r.items():
            m = re.match(value_re, col)
            if not m:
                continue
            place, kind = m.group(1), "maa" if m.group(2).startswith("moving") else "p"
            place = {"north_east": "north_and_east"}.get(place, place)
            out.setdefault(place, {}).setdefault(kind, {})[i] = num(v)
    return out


PLACE_RE = r"^(.*?)_(periodic|moving_annual_average)(?:_.*)?$"


def build_network(t):
    def merge(target, src, metric):
        for place, kinds in src.items():
            for kind, pts in kinds.items():
                name = metric if kind == "p" else metric + "_maa"
                target.setdefault(place, {})[name] = series(pts, 2)

    regions, routes = {}, {}
    merge(regions, wide_by_place(t["3131"], PLACE_RE), "on_time")
    merge(regions, wide_by_place(t["3121"], PLACE_RE), "canc")
    merge(regions, wide_by_place(t["3181a"], PLACE_RE), "dpm")
    merge(regions, wide_by_place(t["3181b"], PLACE_RE), "dpm_nr")
    merge(regions, wide_by_place(t["3181c"], PLACE_RE), "dpm_toc")
    merge(routes, wide_by_place(t["3132"], PLACE_RE), "on_time")
    merge(routes, wide_by_place(t["3122"], PLACE_RE), "canc")
    merge(routes, wide_by_place(t["3182a"], PLACE_RE), "dpm")
    merge(routes, wide_by_place(t["3182b"], PLACE_RE), "dpm_nr")
    merge(routes, wide_by_place(t["3182c"], PLACE_RE), "dpm_toc")

    # Station-weighted punctuality by route (3130c) gives each route's region.
    route_region = {}
    st_route = {}
    for r in t["3130c"]:
        rid = slug(r["network_rail_route"])
        route_region[rid] = r["network_rail_region"]
        i = period_index(r["time_period"])
        d = st_route.setdefault(rid, {"t3": {}, "canc": {}})
        d["t3"][i] = num(r["time_to_3_percentage"])
        d["canc"][i] = num(r["cancellations_percentage"])
    for rid, d in st_route.items():
        if rid in routes:
            routes[rid]["stn_t3"] = series(d["t3"], 1)
            routes[rid]["stn_canc"] = series(d["canc"], 1)

    def nice(place):
        special = {"north_and_east": "North and East", "west_coast_south": "West Coast South",
                   "north_west_and_central": "North West and Central",
                   "wales_and_western": "Wales and Western"}
        return special.get(place, place.replace("_", " ").title().replace(" And ", " and "))

    def pack(d, with_region=False):
        out = []
        for place, m in sorted(d.items()):
            e = {"id": place, "name": nice(place), "m": {k: v for k, v in m.items() if v}}
            if with_region:
                e["region"] = route_region.get(place)
            out.append(e)
        return out

    return {"regions": pack(regions), "routes": pack(routes, True)}


# ---------------------------------------------------------------- stations

def build_stations(t, usage_sheet, detail_sheet, locations):
    # Annual entries and exits (1415a), one column per financial year.
    head = usage_sheet[3]
    year_cols = [(i, fy_index(h)) for i, h in enumerate(head) if h and fy_index(str(h))]
    usage_years = [y for _, y in year_cols]
    breaks = [fy_index(str(h)) for h in head if h and "[b]" in str(h)]
    usage = {}
    for r in usage_sheet[4:]:
        if not r or len(r) < 6 or not r[1]:
            continue
        name = clean_name(r[1])
        usage[name] = {
            "tlc": None if str(r[2]).startswith("[") else r[2],
            "region": None if str(r[4]).startswith("[") else r[4],
            "la": None if str(r[5]).startswith("[") else r[5],
            "u": [num(r[i]) if i < len(r) else None for i, _ in year_cols],
        }
    # Latest-year detail (1410): ticket mix, interchanges, owner.
    dh = detail_sheet[3]
    col = {str(h).split("\n")[-1].strip() if h else "": i for i, h in enumerate(dh)}
    detail = {}
    for r in detail_sheet[4:]:
        if not r or not r[0]:
            continue
        g = lambda k: r[col[k]] if col.get(k) is not None and col[k] < len(r) else None  # noqa: E731
        detail[clean_name(r[0])] = {
            "full": num(g("Full price tickets")), "reduced": num(g("Reduced price tickets")),
            "season": num(g("Season tickets")), "rank": num(g("Rank")),
            "interchanges": num(r[6]) if len(r) > 6 else None,
            "owner": g("Station facility owner"),
        }

    # Punctuality by station (3130a)
    perf = {}
    lo = hi = None
    for r in t["3130a"]:
        i = period_index(r["time_period"])
        lo = i if lo is None else min(lo, i)
        hi = i if hi is None else max(hi, i)
        perf.setdefault(clean_name(r["station_name"]), {})[i] = (
            num(r["time_to_3_percentage"]), num(r["cancellations_percentage"]), num(r["scheduled_stops"]))

    names = sorted(set(perf) | set(usage))
    rows = []
    for n in names:
        u = usage.get(n, {})
        loc = locations.get(n)
        p = perf.get(n, {})
        row = {
            "n": n,
            "c": u.get("tlc") or (loc or {}).get("tlc"),
            "r": u.get("region"),
            "la": u.get("la"),
        }
        if loc:
            row["x"], row["y"] = loc["e"], loc["n"]
        if p:
            rng = range(lo, hi + 1)
            row["t3"] = [p.get(i, (None,) * 3)[0] for i in rng]
            row["cx"] = [p.get(i, (None,) * 3)[1] for i in rng]
            row["ss"] = [p.get(i, (None,) * 3)[2] for i in rng]
        if u.get("u") and any(v is not None for v in u["u"]):
            row["u"] = [None if v is None else round(v) for v in u["u"]]
        if n in detail:
            row["d"] = {k: v for k, v in detail[n].items() if v is not None}
        rows.append(row)

    # By station and operator (3130b), loaded only when someone opens a station.
    by_op = {}
    for r in t["3130b"]:
        op = r["operator_name"]
        if not op or op.startswith("["):
            continue
        i = period_index(r["time_period"]) - lo
        s = by_op.setdefault(clean_name(r["station_name"]), {}).setdefault(
            op, {"t3": [None] * (hi - lo + 1), "cx": [None] * (hi - lo + 1), "ss": [None] * (hi - lo + 1)})
        s["t3"][i] = num(r["time_to_3_percentage"])
        s["cx"][i] = num(r["cancellations_percentage"])
        s["ss"][i] = num(r["scheduled_stops"])

    return (
        {"start": lo, "end": hi, "usage_years": usage_years, "usage_breaks": breaks, "stations": rows},
        {"start": lo, "end": hi, "stations": by_op},
    )


# ---------------------------------------------------------------- usage & freight

def build_usage(t):
    def simple(rows, mapping, dp=2):
        out = {k: {} for k in mapping.values()}
        for r in rows:
            i = period_index(r["time_period"])
            for col, k in mapping.items():
                out[k][i] = num(r[col])
        return {k: series(v, dp) for k, v in out.items()}

    journeys = simple(t["1224"], {
        "dfto_train_operating_companies_journeys_million": "public",
        "other_train_operating_companies_journeys_million": "private",
        "total_dfto_and_other_train_operating_companies_journeys_million": "total",
    }, 3)
    revenue = simple(t["1214"], {
        "dfto_train_operating_companies_travel_revenue_million": "public",
        "other_train_operating_companies_travel_revenue_million": "private",
        "total_dfto_and_other_train_operating_companies_travel_revenue_million": "total",
    }, 2)
    commodities = [c for c in t["1314"][0] if c != "time_period"]
    freight = simple(t["1314"], {c: c.replace("_million_net_tonne_kilometers", "") for c in commodities}, 1)
    f_regions = {}
    for metric, table in (("moved", "1311"), ("canc", "1351"), ("canc_late", "1361")):
        for place, kinds in wide_by_place(t[table], PLACE_RE).items():
            for kind, pts in kinds.items():
                name = metric if kind == "p" else metric + "_maa"
                f_regions.setdefault(place, {})[name] = series(pts, 2)
    # 1311's columns have no 'periodic' marker in some releases; catch those too.
    for r in t["1311"]:
        i = period_index(r["time_period"])
        for colname, v in r.items():
            m = re.match(r"^(.*?)_periodic_million_net_tonne_kilometers$", colname) or \
                re.match(r"^(.*?)_million_net_tonne_kilometers$", colname)
            if m and "moving" not in colname:
                place = m.group(1).replace("_periodic", "")
                f_regions.setdefault(place, {}).setdefault("moved_pts", {})[i] = num(v)
    for place, d in f_regions.items():
        if "moved_pts" in d:
            d["moved"] = series(d.pop("moved_pts"), 1)
    return {"journeys": journeys, "revenue": revenue, "freight_commodities": freight,
            "freight_regions": {k: {m: s for m, s in v.items() if s} for k, v in f_regions.items()}}


# ---------------------------------------------------------------- period dates

def build_periods(sheet, lo, hi):
    dates = {}
    for r in sheet:
        if len(r) >= 4 and isinstance(r[1], str) and "Period" in r[1]:
            try:
                i = period_index(r[1])
            except ValueError:
                continue
            dates[i] = (str(r[2])[:10], str(r[3])[:10])
    out = []
    for i in range(lo, hi + 1):
        s, e = dates.get(i, (None, None))
        out.append({"i": i, "k": period_key(i), "start": s, "end": e})
    return out


# ---------------------------------------------------------------- station files

def station_file_id(name):
    return slug(name)


def write_station_files(stations, station_ops):
    """Split station data: a light index for the list and map (with yearly
    summaries), plus one small file per station with its period-by-period
    figures, loaded only when someone opens that station."""
    folder = DATA / "station"
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.json"):
        old.unlink()
    n_per = stations["end"] - stations["start"] + 1
    for st in stations["stations"]:
        st["id"] = station_file_id(st["n"])
        if "t3" in st:
            cur, prev = station_year(st, n_per), station_year(st, n_per, 13)
            if cur:
                st["yt3"], st["ycx"], st["yss"] = round(cur[0], 1), round(cur[1], 2), cur[2]
            if prev:
                st["pt3"], st["pcx"] = round(prev[0], 1), round(prev[1], 2)
            detail = {"t3": st.pop("t3"), "cx": st.pop("cx"), "ss": st.pop("ss"),
                      "ops": station_ops["stations"].get(st["n"], {})}
            (folder / f"{st['id']}.json").write_text(json.dumps(detail, separators=(",", ":")))


# ---------------------------------------------------------------- main

def write(name, obj):
    path = DATA / name
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
    return path.stat().st_size


def latest(series_obj):
    if not series_obj:
        return None
    vals = series_obj["v"]
    for j in range(len(vals) - 1, -1, -1):
        if vals[j] is not None:
            return series_obj["s"] + j
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", action="store_true", help="reuse earlier downloads in .cache/")
    args = ap.parse_args()

    t = {}
    for theme, table in API_TABLES:
        print(f"fetching {theme}/{table}", flush=True)
        t[table] = fetch_table(theme, table, args.cache)

    ods = {}
    for name, (page, pattern) in ODS_PAGES.items():
        link = find_link(PORTAL + page, pattern, args.cache, name)
        print(f"fetching {link}", flush=True)
        fetch(link, f"ods/{name}.ods", args.cache)
        ods[name] = read_ods(CACHE / "ods" / f"{name}.ods")
    link = find_link(PERIOD_DATES_PAGE[0], PERIOD_DATES_PAGE[1], args.cache, "api_home")
    link = link if link.startswith("http") else PORTAL + link
    fetch(link, "ods/period_dates.ods", args.cache)
    period_sheet = read_ods(CACHE / "ods" / "period_dates.ods")["Railway_period_dates"]

    locations = json.loads((DATA / "reference" / "station_locations.json").read_text())

    operators = build_operators(t)
    network = build_network(t)
    usage_sheet = next(v for k, v in ods["station_usage"].items() if k.startswith("1415a"))
    detail_sheet = next(v for k, v in ods["station_usage_detail"].items() if k.startswith("1410"))
    stations, station_ops = build_stations(t, usage_sheet, detail_sheet, locations)
    usage = build_usage(t)

    gb = next(o for o in operators["operators"] if o["id"] == "great_britain")
    newest = max(filter(None, [latest(gb["m"].get(m)) for m in ("on_time", "canc", "t3")]))
    oldest = min(s["s"] for o in operators["operators"] for s in o["m"].values())
    periods = build_periods(period_sheet, oldest, newest + 1)
    next_period = periods.pop()  # the period ORR will publish next

    leads = build_leads(operators, network, stations, newest, periods)

    DATA.mkdir(exist_ok=True)
    write_station_files(stations, station_ops)
    sizes = {
        "operators.json": write("operators.json", operators),
        "network.json": write("network.json", network),
        "stations.json": write("stations.json", stations),
        "usage.json": write("usage.json", usage),
        "leads.json": write("leads.json", leads),
    }
    # Remember when each set of figures first appeared here, so the page can
    # say "added on" as well as "last checked".
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    try:
        old = json.loads((DATA / "meta.json").read_text())
    except (FileNotFoundError, ValueError):
        old = {}

    def added(key, value):
        same = old.get(key) == value and old.get(key + "_added")
        return old[key + "_added"] if same else now

    meta = {
        "checked": now,
        "latest_period": newest,
        "latest_period_added": added("latest_period", newest),
        "station_latest_period": stations["end"],
        "station_latest_period_added": added("station_latest_period", stations["end"]),
        "usage_latest_year": stations["usage_years"][-1],
        "usage_latest_year_added": added("usage_latest_year", stations["usage_years"][-1]),
        "next_period": next_period,
        "periods": periods,
        "first_year": FIRST_YEAR,
    }
    sizes["meta.json"] = write("meta.json", meta)
    for k, v in sizes.items():
        print(f"  {k:26} {v / 1024:8.0f} KB")
    print("latest period:", period_key(newest), "stations to:", period_key(stations["end"]))
    missing = [st["n"] for st in stations["stations"] if "x" not in st and "yss" in st]
    if missing:
        print(f"note: {len(missing)} stations with figures have no map position. "
              f"Run pipeline/geocode_stations.py to add them: {missing}")


if __name__ == "__main__":
    main()
