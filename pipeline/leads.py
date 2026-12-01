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


def orr_period(i):
    """The label ORR uses for a period in its tables, e.g. 'Apr 2026 to Mar 2027 (Period 07)'."""
    y = 2010 + i // 13
    return f"Apr {y} to Mar {y + 1} (Period {i % 13 + 1:02d})"


def build_leads(operators, network, stations, newest, periods):
    P = Periods(periods)
    ops = [o for o in operators["operators"] if o["id"] not in NATIONAL_IDS]
    big_ops = [o for o in ops if o["id"] not in SMALL_OPERATORS]
    leads = []
    when = P.to_date(newest)
    year_to = when.replace("the four weeks to ", "")
    year_ago = newest - 13

    # source: which ORR table (a key the page knows); where: how to find the
    # figure in ORR's own spreadsheet, so a reporter can check it.
    def add(kind, title, body, link, score, source, where, figures=None):
        leads.append({"kind": kind, "title": title, "body": body, "link": link,
                      "score": round(score, 2), "source": source, "where": where,
                      "figures": figures or {}})

    # ---- Records: worst or best figure in the operator's series -------------
    for o in big_ops:
        for metric, label, worse_is_up, src, table, dp in (
            ("canc", "cancellation rate", True, "cancellations", "3124", 2),
            ("on_time", "On Time score", False, "punctuality", "3138", 1),
        ):
            s = o["m"].get(metric)
            now = at(s, newest)
            if now is None or len(s["v"]) < 39:
                continue
            earlier = [v for v in s["v"][:-1] if v is not None]
            if not earlier:
                continue
            worst = max(earlier) if worse_is_up else min(earlier)
            best = min(earlier) if worse_is_up else max(earlier)
            where = f"ORR table {table}, rows for {o['name']}; latest is {orr_period(newest)}."
            if (now > worst) if worse_is_up else (now < worst):
                add("record", f"{o['name']}: worst {label} in the data",
                    f"{poss(o['name'])} {label} was {fmt_pct(now, dp)} in {when}, its worst since "
                    f"ORR's figures start in {P.label(s['s'])} (previous worst {fmt_pct(worst, dp)}).",
                    f"#/operator/{o['id']}?m={metric}", 9, src, where, {"value": now, "previous": worst})
            elif (now < best) if worse_is_up else (now > best):
                add("better", f"{o['name']}: best {label} in the data",
                    f"{poss(o['name'])} {label} was {fmt_pct(now, dp)} in {when}, its best since "
                    f"ORR's figures start in {P.label(s['s'])} (previous best {fmt_pct(best, dp)}).",
                    f"#/operator/{o['id']}?m={metric}", 9, src, where, {"value": now, "previous": best})

    # ---- Year-on-year swings, same period last year ------------------------
    # Improvements and declines are found and scored the same way.
    def swings(metric, worse_is_up, threshold, label, unit_fmt, src, table):
        rows = []
        for o in big_ops:
            s = o["m"].get(metric)
            now, then = at(s, newest), at(s, year_ago)
            if now is None or then is None:
                continue
            d = now - then
            worse = d > 0 if worse_is_up else d < 0
            rows.append((abs(d), worse, d, o, now, then))
        for want_worse in (True, False):
            pick = sorted([r for r in rows if r[1] == want_worse and r[0] >= threshold], key=lambda r: -r[0])[:3]
            for size, worse, d, o, now, then in pick:
                add("worse" if worse else "better",
                    f"{o['name']}: {label} {'worse' if worse else 'better'} than a year ago",
                    f"{poss(o['name'])} {label} was {unit_fmt(now)} in {when}, against {unit_fmt(then)} "
                    f"in the same period last year, {'a worsening' if worse else 'an improvement'} of {fmt_pp(d)}.",
                    f"#/operator/{o['id']}?m={metric}", 5 + size / threshold, src,
                    f"ORR table {table}, {o['name']}: compare {orr_period(newest)} with {orr_period(year_ago)}.",
                    {"now": now, "year_ago": then, "change": round(d, 2)})

    swings("canc", True, 1.0, "cancellation rate", lambda v: fmt_pct(v, 2), "cancellations", "3124")
    swings("on_time", False, 4.0, "On Time score", fmt_pct, "punctuality", "3138")

    # ---- Delay causes: last 13 periods against the 13 before ----------------
    causes = operators["delay_causes"]
    span = f"{orr_period(newest - 12)} to {orr_period(newest)}"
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
        where = (f"ORR table 3184, {o['name']}: add up the 'TOC on self' columns for {span}, "
                 f"and for the 13 periods before.")
        self_now = sum(v for c, v in now_tot.items() if group_of(c) == "self")
        self_prev = sum(v for c, v in prev_tot.items() if group_of(c) == "self")
        ch = pct(self_now, self_prev)
        if ch is not None and abs(ch) >= 15 and max(self_now, self_prev) > 50000:
            up = ch > 0
            own = [c for c in causes if group_of(c) == "self"]
            driver = max(own, key=lambda c: (now_tot[c] - prev_tot[c]) * (1 if up else -1))
            add("blame" if up else "better",
                f"{o['name']}: delays it caused itself are {'up' if up else 'down'} {abs(ch):.0f}%",
                f"In the year to {year_to}, {o['name']} caused {fmt_int(self_now)} minutes of delay to its "
                f"own trains, {'up' if up else 'down'} from {fmt_int(self_prev)} in the year before. "
                f"The biggest {'rise' if up else 'fall'} came from {CAUSE_LABELS[driver]}.",
                f"#/delays/{o['id']}", 5 + abs(ch) / 20, "delays", where,
                {"now": self_now, "before": self_prev, "change_pct": round(ch, 1), "driver": driver})
        crew_now, crew_prev = now_tot["toc_on_self_traincrew"], prev_tot["toc_on_self_traincrew"]
        cch = pct(crew_now, crew_prev)
        if cch is not None and abs(cch) >= 40 and max(crew_now, crew_prev) > 20000:
            up = cch > 0
            add("blame" if up else "better",
                f"{o['name']}: traincrew delays {'up' if up else 'down'} {abs(cch):.0f}%",
                f"Delay minutes {o['name']} put down to its own traincrew {'rose' if up else 'fell'} from "
                f"{fmt_int(crew_prev)} to {fmt_int(crew_now)} in the latest 13 periods compared with the 13 before. "
                f"This category covers crew shortages and crew arriving late.",
                f"#/delays/{o['id']}", 5 + abs(cch) / 40, "delays",
                f"ORR table 3184, {o['name']}: column 'TOC on self: traincrew', {span} against the 13 periods before.",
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
                f"#/delays/{o['id']}", 4 + own / tot * 3, "cancellations",
                f"ORR table 3124, {o['name']}: the 'train operator fault' column as a share of the four "
                f"responsibility columns, {span}.",
                {"operator_share": round(own / tot * 100, 1)})

    # ---- Network Rail routes ----------------------------------------------
    rows = []
    for r in network["routes"]:
        s = r["m"].get("dpm_nr_maa")
        now, then = at(s, newest), at(s, year_ago)
        if now is not None and then:
            rows.append((pct(now, then), r, now, then))
    for up in (True, False):
        pick = sorted([x for x in rows if (x[0] >= 10 if up else x[0] <= -10)], key=lambda x: -abs(x[0]))[:2]
        for ch, r, now, then in pick:
            add("network" if up else "better",
                f"{r['name']} route: Network Rail delays {'up' if up else 'down'} {abs(ch):.0f}% on a year ago",
                f"On the {r['name']} route, Network Rail caused {now:.1f} minutes of delay per 1,000 train "
                f"miles over the year to {year_to}, against {then:.1f} a year earlier.",
                f"#/network?route={r['id']}", 5 + abs(ch) / 15, "routes",
                f"ORR table 3182b, {r['name']} moving annual average column: {orr_period(newest)} "
                f"against {orr_period(year_ago)}.",
                {"now": now, "year_ago": then, "change_pct": round(ch, 1)})

    # ---- Stations ----------------------------------------------------------
    s_end = stations["end"]
    s_when = P.to_date(s_end).replace("the four weeks to ", "")
    n_per = s_end - stations["start"] + 1
    s_where = (f"ORR table 3130 (sheet 3130a_Stations), rows for each station, {orr_period(s_end - 12)} to "
               f"{orr_period(s_end)}. Our figure averages those periods, weighted by scheduled stops.")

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
            "#/stations?sort=t3", 6, "stations", s_where, {"stations": [s["n"] for s, _, _ in worst]})
        worst_c = sorted(busy, key=lambda x: -x[1][1])[:5]
        names = ", ".join(f"{s['n']} ({c[1]:.1f}%)" for s, c, _ in worst_c)
        add("station", "Busy stations with the most cancellations",
            f"Highest cancellation rates over the year to {s_when}, among stations with at least 20,000 "
            f"scheduled stops: {names}.",
            "#/stations?sort=cx", 6, "stations", s_where, {"stations": [s["n"] for s, _, _ in worst_c]})
        moved = [x for x in busy if x[2]]
        for up in (False, True):
            pick = sorted(moved, key=lambda x: (x[1][0] - x[2][0]) * (-1 if up else 1))[:5]
            if not pick or abs(pick[0][1][0] - pick[0][2][0]) < 3:
                continue
            names = ", ".join(f"{s['n']} ({p[0]:.1f}% to {c[0]:.1f}%)" for s, c, p in pick)
            add("better" if up else "station",
                f"Busy stations where punctuality {'improved' if up else 'fell'} most",
                f"Biggest {'rises' if up else 'falls'} in trains arriving within three minutes, comparing the "
                f"year to {s_when} with the year before: {names}.",
                f"#/stations?sort=t3_change{'&dir=desc' if up else ''}", 5 + abs(pick[0][1][0] - pick[0][2][0]) / 3,
                "stations", s_where, {"stations": [s["n"] for s, _, _ in pick]})

    # ---- Station footfall ---------------------------------------------------
    years = stations["usage_years"]
    if len(years) >= 2:
        y_now = years[-1]
        pre = years.index(2018) if 2018 in years else None
        u_where = f"ORR table 1415 (sheet 1415a_Entries_and_Exits), station rows, columns for Apr {y_now - 1} to Mar {y_now} and Apr {y_now} to Mar {y_now + 1}."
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
                "#/stations?sort=usage_change", 4.5, "usage", u_where, {"stations": [s["n"] for _, s, _ in rises]})
        falls = sorted(rows, key=lambda x: x[0])[:5]
        if falls and falls[0][0] < 0:
            add("usage", "Big stations losing passengers",
                f"Biggest falls in entries and exits in {yl}, among stations with over a million: "
                + ", ".join(f"{s['n']} ({c:.0f}%)" for c, s, _ in falls) + ". "
                "Check ORR's notes: method changes and new stations nearby can cause falls.",
                "#/stations?sort=usage_change&dir=asc", 4.5, "usage", u_where, {"stations": [s["n"] for _, s, _ in falls]})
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
                    "#/stations?sort=usage_vs_2018&dir=asc", 4, "usage",
                    f"ORR table 1415 (sheet 1415a_Entries_and_Exits), station rows, columns for Apr 2018 to Mar 2019 and Apr {y_now} to Mar {y_now + 1}.",
                    {"stations": [s["n"] for _, s in lag]})

    leads.sort(key=lambda l: -l["score"])

    # ---- National headline numbers -----------------------------------------
    gb = next(o for o in operators["operators"] if o["id"] == "great_britain")
    headline = {}
    for m in ("on_time", "t3", "t15", "canc", "lateness"):
        s = gb["m"].get(m)
        headline[m] = {"now": at(s, newest), "year_ago": at(s, year_ago),
                       "maa": at(gb["m"].get(m + "_maa"), newest) if gb["m"].get(m + "_maa") else None}
    return {"period": newest, "station_period": s_end, "headline": headline, "leads": leads}
