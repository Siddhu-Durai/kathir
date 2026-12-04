"""Cleaning of raw mandi price rows.

Problems seen in the real data and handled here:
  * kg vs quintal mix-ups (a price of 35 instead of 3,500)
  * min greater than max, modal outside the min-max range
  * several rows (varieties/grades) for the same market and day
  * single-day spikes that neighbouring days do not confirm
All prices are in Rs per quintal (100 kg).
"""
import datetime as dt
import statistics
from collections import defaultdict

from common import parse_date, to_float


def _median(xs):
    return statistics.median(xs) if xs else None


def clean_rows(rows, lo, hi):
    """rows: dicts with date, district, market, min, modal, max, arrivals (strings or numbers).
    lo, hi: plausible Rs/quintal range for the crop.
    Returns (series_by_market, report). series_by_market[market] = sorted list of dicts
    {date, district, min, modal, max, arrivals, flags}."""
    report = {"rows_in": len(rows), "invalid": 0, "unit_fixed": 0, "implausible": 0,
              "swapped_min_max": 0, "clamped_modal": 0, "spikes": 0}
    grouped = defaultdict(lambda: defaultdict(list))
    district_of = {}

    for r in rows:
        d = parse_date(r.get("date"))
        market = str(r.get("market", "")).strip()
        modal = to_float(r.get("modal"))
        if d is None or not market or modal is None or modal <= 0:
            report["invalid"] += 1
            continue
        mn = to_float(r.get("min"))
        mx = to_float(r.get("max"))
        mn = mn if (mn and mn > 0) else modal
        mx = mx if (mx and mx > 0) else modal

        if modal < lo and lo <= modal * 100 <= hi:      # entered per kg, not per quintal
            modal, mn, mx = modal * 100, mn * 100, mx * 100
            report["unit_fixed"] += 1
        if not (lo <= modal <= hi):
            report["implausible"] += 1
            continue
        if mn > mx:
            mn, mx = mx, mn
            report["swapped_min_max"] += 1
        if modal < mn or modal > mx:
            modal = min(max(modal, mn), mx)
            report["clamped_modal"] += 1
        # min/max may still be wrong by a unit error; clip them to a sane band around modal
        mn = max(mn, modal * 0.4)
        mx = min(mx, modal * 2.5)
        arr = to_float(r.get("arrivals"))
        grouped[market][d].append((mn, modal, mx, arr))
        if r.get("district"):
            district_of[market] = str(r["district"]).strip()

    series = {}
    for market, days in grouped.items():
        out = []
        for d in sorted(days):
            vals = days[d]
            arrs = [v[3] for v in vals if v[3] is not None]
            out.append({
                "date": d, "district": district_of.get(market, ""),
                "min": min(v[0] for v in vals), "modal": _median([v[1] for v in vals]),
                "max": max(v[2] for v in vals), "arrivals": sum(arrs) if arrs else None,
            })
        out = _drop_spikes(out, report)
        series[market] = out
    return series, report


def _drop_spikes(entries, report):
    """Drop an observation that differs strongly (>40%) from the median of the days
    before AND the days after, when those two medians agree with each other."""
    keep = []
    n = len(entries)
    for i, e in enumerate(entries):
        before = [x["modal"] for x in entries[max(0, i - 5):i]
                  if (e["date"] - x["date"]).days <= 20]
        after = [x["modal"] for x in entries[i + 1:i + 6]
                 if (x["date"] - e["date"]).days <= 20]
        if len(before) >= 2 and len(after) >= 2:
            mb, ma, v = _median(before), _median(after), e["modal"]
            if abs(mb / ma - 1) <= 0.25 and abs(v / mb - 1) > 0.4 and abs(v / ma - 1) > 0.4:
                report["spikes"] += 1
                continue
        keep.append(e)
    return keep


def latest_is_suspect(entries):
    """The newest observation cannot be checked against later days. Flag it when it
    differs by more than 40% from the median of the previous five observations."""
    if len(entries) < 4:
        return False
    prev = [x["modal"] for x in entries[-6:-1]]
    return abs(entries[-1]["modal"] / _median(prev) - 1) > 0.4


def region_series(series_by_market):
    """One series for the whole state: per day, the median of the market modal prices."""
    by_day = defaultdict(list)
    for entries in series_by_market.values():
        for e in entries:
            by_day[e["date"]].append(e)
    out = []
    for d in sorted(by_day):
        es = by_day[d]
        arrs = [e["arrivals"] for e in es if e["arrivals"] is not None]
        out.append({"date": d, "district": "", "min": min(e["min"] for e in es),
                    "modal": _median([e["modal"] for e in es]),
                    "max": max(e["max"] for e in es),
                    "arrivals": sum(arrs) if arrs else None})
    return out
