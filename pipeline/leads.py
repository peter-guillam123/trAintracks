"""Automatic flags: things in the latest ORR data that might be worth a look.

Each lead is a plain sentence built from ORR figures, a link to the chart that
shows it, and the numbers behind it. They are prompts for a reporter, not
findings: the page says so. Comparisons are with the same period a year
earlier, because rail performance is strongly seasonal (autumn leaf-fall,
winter weather, summer heat).
"""
from statistics import mean

SMALL_OPERATORS = {"caledonian_sleeper", "heathrow_express"}  # few trains: volatile percentages
NATIONAL_IDS = {"great_britain", "england_and_wales", "scotland"}

DELAY_GROUPS = {
    "nr": "Network Rail",
    "self": "the operator itself",
    "other": "other operators",
}
CAUSE_LABELS = {
    "nr_on_toc_external": "external events (trespass, vandalism, fatalities and similar)",
    "nr_on_toc_network_management_other": "network management and other Network Rail causes",
    "nr_on_toc_non_track_assets": "Network Rail non-track assets (signals, power, points)",
    "nr_on_toc_severe_weather": "severe weather",
    "nr_on_toc_track": "track faults",
    "toc_on_self_fleet": "its own trains (fleet faults)",
    "toc_on_self_operations": "its own operations (dispatch, control)",
    "toc_on_self_stations": "its own stations",
    "toc_on_self_toc_other": "other causes of its own",
    "toc_on_self_traincrew": "its own traincrew (shortages, late crew)",
}


def at(s, i):
    if not s:
        return None
    j = i - s["s"]
    if 0 <= j < len(s["v"]):
        return s["v"][j]
    return None


def window(s, end, n=13):
    vals = [at(s, i) for i in range(end - n + 1, end + 1)]
    return vals if all(v is not None for v in vals) else None


def group_of(cause):
    if cause.startswith("nr_on_toc"):
        return "nr"
    if cause.startswith("toc_on_self"):
        return "self"
    return "other"


def pct(a, b):
    return (a - b) / b * 100 if b else None


def fmt_pct(v, dp=1):
    return f"{v:.{dp}f}%"


def fmt_pp(v):
    return f"{abs(v):.1f} percentage point{'s' if abs(v) != 1 else ''}"


def poss(name):
    return name + ("'" if name.endswith("s") else "'s")


def fmt_int(v):
    return f"{round(v):,}"


class Periods:
    def __init__(self, periods):
        self.by_i = {p["i"]: p for p in periods}

    def label(self, i):
        p = self.by_i.get(i)
        y = 2010 + i // 13
        base = f"period {i % 13 + 1} of {y}-{str(y + 1)[2:]}"
        return base

    def to_date(self, i):
        p = self.by_i.get(i)
        if not p or not p["end"]:
            return self.label(i)
        from datetime import date
        d = date.fromisoformat(p["end"])
        return f"the four weeks to {d.day} {d.strftime('%B %Y')}"


def station_year(st, n_per, back=0):
    """Average of a station's last 13 periods (ending `back` periods ago),
    weighted by scheduled stops: (Time to 3 %, cancellations %, stops)."""
    if "t3" not in st:
        return None
    hi = n_per - back
    lo = hi - 13
    if lo < 0:
        return None
    ss, t3, cx = st["ss"][lo:hi], st["t3"][lo:hi], st["cx"][lo:hi]
    if any(v is None for v in ss + t3 + cx):
        return None
    w = sum(ss)
    if not w:
        return None
    return (sum(a * b for a, b in zip(t3, ss)) / w, sum(a * b for a, b in zip(cx, ss)) / w, w)


def build_leads(operators, network, stations, newest, periods):
    P = Periods(periods)
    ops = [o for o in operators["operators"] if o["id"] not in NATIONAL_IDS]
    big_ops = [o for o in ops if o["id"] not in SMALL_OPERATORS]
    leads = []
    when = P.to_date(newest)
    year_ago = newest - 13

    def add(kind, title, body, link, score, figures=None):
        leads.append({"kind": kind, "title": title, "body": body, "link": link,
                      "score": round(score, 2), "figures": figures or {}})

    # ---- Records: worst figure in the operator's series --------------------
    for o in big_ops:
        c = o["m"].get("canc")
        latest = at(c, newest)
        if latest is None or len(c["v"]) < 39:
            continue
        earlier = [v for v in c["v"][:-1] if v is not None]
        if earlier and latest > max(earlier):
            first = P.label(c["s"])
            add("record", f"{o['name']}: most cancellations in the data",
                f"{o['name']} cancelled {fmt_pct(latest, 2)} of trains in {when}. "
                f"That is its highest in ORR's figures, which start in {first}.",
                f"#/operator/{o['id']}?m=canc", 9 + latest,
                {"value": latest, "previous_high": max(earlier)})
        ot = o["m"].get("on_time")
        lo = at(ot, newest)
        if lo is not None and len(ot["v"]) >= 39:
            earlier = [v for v in ot["v"][:-1] if v is not None]
            if earlier and lo < min(earlier):
                add("record", f"{o['name']}: worst On Time score in the data",
                    f"{o['name']} ran {fmt_pct(lo)} of station stops On Time in {when}, "
                    f"its lowest since ORR's figures start in {P.label(ot['s'])}.",
                    f"#/operator/{o['id']}?m=on_time", 9 + (100 - lo) / 10,
                    {"value": lo, "previous_low": min(earlier)})

    # ---- Year-on-year swings, same period last year ------------------------
    def swings(metric, worse_is_up, threshold, label, unit_fmt):
        rows = []
        for o in big_ops:
            s = o["m"].get(metric)
            now, then = at(s, newest), at(s, year_ago)
            if now is None or then is None:
                continue
            rows.append((now - then, o, now, then))
        worse = sorted(rows, key=lambda r: -r[0] if worse_is_up else r[0])
        better = list(reversed(worse))
        for d, o, now, then in worse[:3]:
            if (d >= threshold) if worse_is_up else (d <= -threshold):
                add("worse", f"{o['name']}: {label} worse than a year ago",
                    f"{poss(o['name'])} {label} was {unit_fmt(now)} in {when}, against {unit_fmt(then)} "
                    f"in the same period last year, a change of {fmt_pp(d)}.",
                    f"#/operator/{o['id']}?m={metric}", 5 + abs(d) / threshold,
                    {"now": now, "year_ago": then, "change": round(d, 2)})
        for d, o, now, then in better[:2]:
            if (d <= -threshold) if worse_is_up else (d >= threshold):
                add("better", f"{o['name']}: {label} better than a year ago",
                    f"{poss(o['name'])} {label} was {unit_fmt(now)} in {when}, against {unit_fmt(then)} "
                    f"a year earlier, an improvement of {fmt_pp(d)}.",
                    f"#/operator/{o['id']}?m={metric}", 3 + abs(d) / threshold,
                    {"now": now, "year_ago": then, "change": round(d, 2)})

    swings("canc", True, 1.0, "cancellation rate", lambda v: fmt_pct(v, 2))
    swings("on_time", False, 4.0, "On Time score", fmt_pct)

    # ---- Delay causes: last 13 periods against the 13 before ----------------
    causes = operators["delay_causes"]
    for o in big_ops:
        now_tot, prev_tot = {}, {}
        ok = True
        for c in causes:
            s = o["m"].get("d_" + c)
            a, b = window(s, newest), window(s, newest - 13)
            if a is None or b is None:
                ok = False
                break
            now_tot[c], prev_tot[c] = sum(a), sum(b)
        if not ok:
            continue
        self_now = sum(v for c, v in now_tot.items() if group_of(c) == "self")
        self_prev = sum(v for c, v in prev_tot.items() if group_of(c) == "self")
        ch = pct(self_now, self_prev)
        if ch is not None and ch >= 15 and self_now > 50000:
            driver = max((c for c in causes if group_of(c) == "self"),
                         key=lambda c: now_tot[c] - prev_tot[c])
            add("blame", f"{o['name']}: delays it caused itself are up {ch:.0f}%",
                f"In the year to {when.replace('the four weeks to ', '')}, {o['name']} caused "
                f"{fmt_int(self_now)} minutes of delay to its own trains, up from {fmt_int(self_prev)} "
                f"in the year before. The biggest rise came from {CAUSE_LABELS[driver]}.",
                f"#/delays/{o['id']}", 4 + ch / 20,
                {"now": self_now, "before": self_prev, "change_pct": round(ch, 1), "driver": driver})
        crew_now, crew_prev = now_tot["toc_on_self_traincrew"], prev_tot["toc_on_self_traincrew"]
        cch = pct(crew_now, crew_prev)
        if cch is not None and cch >= 40 and crew_now > 20000:
            add("blame", f"{o['name']}: traincrew delays up {cch:.0f}%",
                f"Delay minutes {o['name']} put down to its own traincrew rose from {fmt_int(crew_prev)} "
                f"to {fmt_int(crew_now)} in the latest 13 periods compared with the 13 before. "
                f"This category covers crew shortages and crew arriving late.",
                f"#/delays/{o['id']}", 4 + cch / 40,
                {"now": crew_now, "before": crew_prev, "change_pct": round(cch, 1)})

    # ---- Cancellations by who was responsible ------------------------------
    for o in big_ops:
        parts = {k: window(o["m"].get(k), newest) for k in ("cr_nr", "cr_nr_ext", "cr_toc", "cr_toc_ext")}
        if any(v is None for v in parts.values()):
            continue
        tot = sum(sum(v) for v in parts.values())
        own = sum(parts["cr_toc"])
        if tot and own / tot >= 0.6 and tot > 2000:
            add("blame", f"{o['name']}: most cancellations were its own fault",
                f"Over the latest 13 periods, ORR puts {own / tot * 100:.0f}% of {poss(o['name'])} "
                f"cancellations down to the operator itself, not Network Rail or outside events.",
                f"#/delays/{o['id']}", 3 + own / tot * 3,
                {"operator_share": round(own / tot * 100, 1)})

    # ---- Network Rail routes ----------------------------------------------
    rows = []
    for r in network["routes"]:
        s = r["m"].get("dpm_nr_maa")
        now, then = at(s, newest), at(s, year_ago)
        if now is not None and then:
            rows.append((pct(now, then), r, now, then))
    for ch, r, now, then in sorted(rows, key=lambda x: -x[0])[:2]:
        if ch >= 10:
            add("network", f"{r['name']} route: Network Rail delays up {ch:.0f}% on a year ago",
                f"On the {r['name']} route, Network Rail caused {now:.1f} minutes of delay per 1,000 train "
                f"miles over the year to {when.replace('the four weeks to ', '')}, against {then:.1f} a year earlier.",
                f"#/network?route={r['id']}", 3 + ch / 15,
                {"now": now, "year_ago": then, "change_pct": round(ch, 1)})

    # ---- Stations ----------------------------------------------------------
    s_end = stations["end"]
    s_when = P.to_date(s_end).replace("the four weeks to ", "")
    n_per = s_end - stations["start"] + 1

    busy = []
    for st in stations["stations"]:
        cur = station_year(st, n_per)
        prev = station_year(st, n_per, 13)
        if cur and cur[2] >= 20000:
            busy.append((st, cur, prev))
    if busy:
        worst = sorted(busy, key=lambda x: x[1][0])[:5]
        names = ", ".join(f"{s['n']} ({c[0]:.1f}%)" for s, c, _ in worst)
        add("station", "Busy stations with the worst punctuality",
            f"Among stations with at least 20,000 scheduled stops a year, these had the lowest share of "
            f"trains arriving within three minutes over the year to {s_when}: {names}. "
            f"These are our averages of ORR's period figures, weighted by scheduled stops.",
            "#/stations?sort=t3", 6, {"stations": [s["n"] for s, _, _ in worst]})
        worst_c = sorted(busy, key=lambda x: -x[1][1])[:5]
        names = ", ".join(f"{s['n']} ({c[1]:.1f}%)" for s, c, _ in worst_c)
        add("station", "Busy stations with the most cancellations",
            f"Highest cancellation rates over the year to {s_when}, among stations with at least 20,000 "
            f"scheduled stops: {names}.",
            "#/stations?sort=cx", 6, {"stations": [s["n"] for s, _, _ in worst_c]})
        falls = sorted([x for x in busy if x[2]], key=lambda x: x[1][0] - x[2][0])[:5]
        if falls and falls[0][1][0] - falls[0][2][0] <= -3:
            names = ", ".join(f"{s['n']} ({p[0]:.1f}% to {c[0]:.1f}%)" for s, c, p in falls)
            add("station", "Busy stations where punctuality fell most",
                f"Biggest falls in trains arriving within three minutes, comparing the year to {s_when} "
                f"with the year before: {names}.",
                "#/stations?sort=t3_change", 7, {"stations": [s["n"] for s, _, _ in falls]})

    # ---- Station footfall ---------------------------------------------------
    years = stations["usage_years"]
    if len(years) >= 2:
        y_now, y_prev = years[-1], years[-2]
        pre = years.index(2018) if 2018 in years else None
        rows = []
        for st in stations["stations"]:
            u = st.get("u")
            if not u or u[-1] is None or u[-2] is None or u[-2] < 1_000_000:
                continue
            rows.append((pct(u[-1], u[-2]), st, u))
        yl = f"April {y_now} to March {y_now + 1}"
        rises = sorted(rows, key=lambda x: -x[0])[:5]
        if rises:
            add("usage", "Fastest-growing big stations",
                f"Stations with over a million entries and exits a year that grew most in {yl}: "
                + ", ".join(f"{s['n']} (+{c:.0f}%)" for c, s, _ in rises) + ".",
                "#/stations?sort=usage_change", 4, {"stations": [s["n"] for _, s, _ in rises]})
        falls = sorted(rows, key=lambda x: x[0])[:5]
        if falls and falls[0][0] < 0:
            add("usage", "Big stations losing passengers",
                f"Biggest falls in entries and exits in {yl}, among stations with over a million: "
                + ", ".join(f"{s['n']} ({c:.0f}%)" for c, s, _ in falls) + ". "
                "Check ORR's notes: method changes and new stations nearby can cause falls.",
                "#/stations?sort=usage_change&dir=asc", 4.5, {"stations": [s["n"] for _, s, _ in falls]})
        if pre is not None:
            rows = []
            for st in stations["stations"]:
                u = st.get("u")
                if u and u[pre] and u[pre] >= 2_000_000 and u[-1] is not None:
                    rows.append((pct(u[-1], u[pre]), st))
            lag = sorted(rows, key=lambda x: x[0])[:5]
            if lag:
                add("usage", "Big stations still well below pre-pandemic use",
                    f"Compared with April 2018 to March 2019, these stations (2 million or more entries and "
                    f"exits then) have recovered least: "
                    + ", ".join(f"{s['n']} ({c:.0f}%)" for c, s in lag) + ". "
                    "ORR changed its method in 2022-23 and new lines such as the Elizabeth line moved "
                    "passengers between stations, so check each one before comparing.",
                    "#/stations?sort=usage_vs_2018&dir=asc", 4, {"stations": [s["n"] for _, s in lag]})

    leads.sort(key=lambda l: -l["score"])

    # ---- National headline numbers -----------------------------------------
    gb = next(o for o in operators["operators"] if o["id"] == "great_britain")
    headline = {}
    for m in ("on_time", "t3", "t15", "canc", "lateness"):
        s = gb["m"].get(m)
        headline[m] = {"now": at(s, newest), "year_ago": at(s, year_ago),
                       "maa": at(gb["m"].get(m + "_maa"), newest) if gb["m"].get(m + "_maa") else None}
    return {"period": newest, "station_period": s_end, "headline": headline, "leads": leads}
