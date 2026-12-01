"""One-off: give each ORR station a map position from NaPTAN.

Positions are British National Grid eastings and northings in metres, which
make a good flat map of Great Britain without any projection maths.

NaPTAN (the Department for Transport's register of public transport stops)
has every rail station's location but no three-letter code, so we match on
station name. Run rarely (new stations open a few times a year):

    python3 pipeline/geocode_stations.py naptan_rail.csv table1410.ods [table3130a.json]

The optional third file adds stations that have punctuality figures but are
too new to appear in the station usage table.

Writes data/reference/station_locations.json and prints anything unmatched.
"""
import csv
import difflib
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ods import read_ods  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent

# County shorthand NaPTAN uses in brackets, mapped to ORR's longer forms.
ABBR = {
    "lancs": "lancashire", "hants": "hampshire", "yorks": "yorkshire",
    "herts": "hertfordshire", "beds": "bedfordshire", "berks": "berkshire",
    "bucks": "buckinghamshire", "notts": "nottinghamshire", "leics": "leicestershire",
    "wilts": "wiltshire", "cambs": "cambridgeshire", "pembs": "pembrokeshire",
    "s": "south", "n": "north", "w": "west", "e": "east", "intl": "international",
    "lanarks": "lanarkshire", "glos": "gloucestershire", "staffs": "staffordshire",
    "worcs": "worcestershire", "salop": "shropshire", "oxon": "oxfordshire",
    "st": "saint",
}

# Hand-checked matches where names differ too much to match automatically.
MANUAL = {
    "Leuchars (For St. Andrews)": "Leuchars",
    "James Cook University Hospital": "James Cook",
    "Rhoose Cardiff International Airport": "Rhoose",
    "Newark Northgate": "Newark North Gate",
    "Loughborough": "Loughborough (Leics)",
    "Dorking (Main)": "Dorking",
    "Dockyard (Devonport)": "Dockyard (Plymouth)",
    "Cark and Cartmel": "Cark",
    "Lincoln": "Lincoln Central",
    "Seer Green and Jordans": "Seer Green",
    "Chafford Hundred Lakeside": "Chafford Hundred",
    "Dunfermline City": "Dunfermline Town",
    "Highbridge and Burnham": "Highbridge and Burnham-on-Sea",
    "Kempton Park Racecourse": "Kempton Park",
    "Ravenglass for Eskdale": "Ravenglass",
    "Prestwick Town": "Prestwick",
    "Brent Cross West": "Brent Cross West Station",
    "Rainham (Essex)": "Rainham (London)",
    "Reedham (London)": "Reedham (Surrey)",
}


def clean_name(s):
    """ORR tags some names with footnote markers such as '[note 1]'."""
    return re.sub(r"\s*\[note \d+\]", "", s).strip()


def words(s):
    s = s.lower().replace("&", " and ")
    s = re.sub(r"\b(rail|railway) station\b", " ", s)
    s = re.sub(r"\(rail station only\)", " ", s)
    s = re.sub(r"\[note \d+\]", " ", s)
    s = re.sub(r"[’'.]", "", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return [ABBR.get(w, w) for w in s.split()]


def norm(s):
    return " ".join(words(s))


def base(s):
    return norm(re.sub(r"\(.*?\)", " ", s))


def close_together(cands, metres=1500):
    es = [float(c["Easting"]) for c in cands]
    ns = [float(c["Northing"]) for c in cands]
    return max(es) - min(es) < metres and max(ns) - min(ns) < metres


def main(naptan_csv, ods_1410, extra_json=None):
    nap = [
        r for r in csv.DictReader(open(naptan_csv, encoding="utf-8-sig"))
        if r["StopType"] == "RLY" and r["Status"] == "active"
    ]
    by_norm, by_base = {}, {}
    for r in nap:
        by_norm.setdefault(norm(r["CommonName"]), []).append(r)
        by_base.setdefault(base(r["CommonName"]), []).append(r)

    sheet = read_ods(ods_1410)["1410_Entries_Exits_Interchanges"]
    header = sheet[3]
    col = {h.split("\n")[0].strip(): i for i, h in enumerate(header) if h}
    i_name, i_tlc = 0, header.index("Three Letter Code\n(TLC)")
    stations = [(clean_name(r[i_name]), r[i_tlc]) for r in sheet[4:] if r and r[i_name]]
    if extra_json:
        known = {n for n, _ in stations}
        extra = sorted({r["station_name"] for r in json.load(open(extra_json))} - known)
        stations += [(n, None) for n in extra]

    out, unmatched, how = {}, [], {}
    for name, tlc in stations:
        target = MANUAL.get(name, name)
        hit, method = None, None
        cands = by_norm.get(norm(target), [])
        if len(cands) == 1 or (cands and close_together(cands)):
            # Big stations sometimes have several NaPTAN entries a few hundred
            # metres apart (one per platform group); any of them will do.
            hit, method = cands[0], "exact"
        if not hit:
            cands = by_base.get(base(target), [])
            if len(cands) == 1:
                hit, method = cands[0], "base"
            elif len(cands) > 1:
                # Pick the candidate whose bracketed county best matches ours.
                q = set(words(" ".join(re.findall(r"\((.*?)\)", target))))
                scored = sorted(
                    cands,
                    key=lambda c: -len(q & set(words(" ".join(re.findall(r"\((.*?)\)", c["CommonName"]))))),
                )
                top = scored[0]
                tq = set(words(" ".join(re.findall(r"\((.*?)\)", top["CommonName"]))))
                if q & tq:
                    hit, method = top, "county"
        if not hit:
            close = difflib.get_close_matches(norm(target), list(by_norm), n=1, cutoff=0.88)
            if close and len(by_norm[close[0]]) == 1:
                hit, method = by_norm[close[0]][0], "fuzzy"
        if hit:
            out[name] = {
                "tlc": tlc,
                "e": int(float(hit["Easting"])),
                "n": int(float(hit["Northing"])),
                "naptan": hit["CommonName"],
            }
            how[method] = how.get(method, 0) + 1
        else:
            unmatched.append(name)

    dest = ROOT / "data" / "reference" / "station_locations.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"), sort_keys=True))
    print(f"matched {len(out)} of {len(stations)} {how}")
    print("fuzzy matches (check these):")
    for k, v in out.items():
        if norm(v["naptan"]) != norm(MANUAL.get(k, k)) and base(v["naptan"]) != base(k):
            print(f"  {k}  ->  {v['naptan']}")
    print(f"unmatched ({len(unmatched)}):", unmatched)


if __name__ == "__main__":
    main(*sys.argv[1:4])
