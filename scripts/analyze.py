#!/usr/bin/env python3
"""Analyse cleaned prices and write the JSON files the website reads.

For every crop and market it computes: latest price and averages, seasonal pattern
(classical ratio-to-moving-average), an 8-week outlook, a sell/wait signal built from
transparent rules, a back-test of that signal on past data, and how often the price
actually changes from one day to the next.

Everything here is a statistical summary of past prices. It is not a guarantee.
Standard library only.
"""
import argparse
import datetime as dt
import math
import os
import statistics
import sys
from bisect import bisect_right
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (RAW_DIR, SITE_DATA_DIR, DATA_DIR, load_crops, load_json, load_msp,  # noqa: E402
                    raw_path, read_csv, save_json, slug)
from clean import clean_rows, latest_is_suspect, region_series  # noqa: E402


# ---------------------------------------------------------------- helpers
def mean(xs):
    xs = list(xs)
    return sum(xs) / len(xs) if xs else None


def rnd(x, nd=0):
    if x is None:
        return None
    return int(round(x)) if nd == 0 else round(x, nd)


def quantile(sorted_xs, q):
    if not sorted_xs:
        return None
    pos = (len(sorted_xs) - 1) * q
    lo, hi = int(math.floor(pos)), int(math.ceil(pos))
    return sorted_xs[lo] + (sorted_xs[hi] - sorted_xs[lo]) * (pos - lo)


class Series:
    """Daily observations (dicts with date, modal, min, max, arrivals), sorted by date."""

    def __init__(self, entries):
        self.e = sorted(entries, key=lambda x: x["date"])
        self.dates = [x["date"] for x in self.e]

    def upto(self, d):
        return bisect_right(self.dates, d)

    def window(self, end, days):
        lo = bisect_right(self.dates, end - dt.timedelta(days=days))
        hi = bisect_right(self.dates, end)
        return self.e[lo:hi]

    def between(self, start_excl, end_incl):
        lo = bisect_right(self.dates, start_excl)
        hi = bisect_right(self.dates, end_incl)
        return self.e[lo:hi]


def slope_pct_week(entries, as_of):
    """Straight-line trend of the modal price, in percent of the average per week."""
    pts = [((e["date"] - as_of).days, e["modal"]) for e in entries]
    if len(pts) < 4:
        return None
    n = len(pts)
    mx = sum(p[0] for p in pts) / n
    my = sum(p[1] for p in pts) / n
    sxx = sum((p[0] - mx) ** 2 for p in pts)
    if sxx == 0 or my == 0:
        return None
    slope = sum((p[0] - mx) * (p[1] - my) for p in pts) / sxx
    return slope * 7 / my * 100


# ---------------------------------------------------------------- statistics
def make_stats(s, as_of):
    i = s.upto(as_of)
    if i == 0:
        return None
    last = s.e[i - 1]
    w30 = s.window(as_of, 30)
    w90 = [x["modal"] for x in s.window(as_of, 90)]
    pct = None
    if len(w90) >= 10:
        pct = rnd(100 * sum(1 for v in w90 if v <= last["modal"]) / len(w90))
    return {
        "last_date": last["date"], "last": last["modal"], "min": last["min"], "max": last["max"],
        "avg7": mean(x["modal"] for x in s.window(as_of, 7)),
        "avg30": mean(x["modal"] for x in w30),
        "avg90": mean(w90),
        "low30": min((x["modal"] for x in w30), default=None),
        "high30": max((x["modal"] for x in w30), default=None),
        "pct90": pct, "n30": len(w30),
    }


def export_stats(st):
    if st is None:
        return None
    out = {k: rnd(v) for k, v in st.items() if k not in ("last_date", "pct90", "n30")}
    out["last_date"] = st["last_date"].isoformat()
    out["pct90"] = st["pct90"]
    out["n30"] = st["n30"]
    return out


def stickiness(s, as_of):
    """Share of day-to-day steps (last 180 days) where the modal price did not change."""
    w = s.window(as_of, 180)
    same = total = 0
    for a, b in zip(w, w[1:]):
        if (b["date"] - a["date"]).days <= 3:
            total += 1
            same += abs(a["modal"] - b["modal"]) < 1e-9
    return round(same / total, 2) if total >= 20 else None


# ---------------------------------------------------------------- seasonality
def _month_index(d):
    return d.year * 12 + d.month - 1


def seasonal_index(entries):
    """Classical decomposition (ratio to centred 12-month moving average).
    Needs at least 24 months of data. Returns None when there is not enough."""
    if not entries:
        return None
    by = defaultdict(list)
    for e in entries:
        by[_month_index(e["date"])].append(e["modal"])
    last_date = entries[-1]["date"]
    last_m = _month_index(last_date)
    mm = {m: sum(v) / len(v) for m, v in by.items()
          if len(v) >= 3 and not (m == last_m and last_date.day < 25)}   # skip a partial last month
    if len(mm) < 24:
        return None
    keys = sorted(mm)
    segs, seg = [], [(keys[0], mm[keys[0]])]
    for k in keys[1:]:
        pm, pv = seg[-1]
        gap = k - pm - 1
        if gap <= 3:                                    # fill short gaps by straight-line interpolation
            for j in range(1, gap + 1):
                seg.append((pm + j, pv + (mm[k] - pv) * j / (gap + 1)))
            seg.append((k, mm[k]))
        else:
            segs.append(seg)
            seg = [(k, mm[k])]
    segs.append(seg)
    seg = max(segs, key=len)
    if len(seg) < 24:
        return None
    v = [x[1] for x in seg]
    m0, n = seg[0][0], len(seg)
    ratios = defaultdict(list)
    for t in range(6, n - 6):
        ma = (0.5 * v[t - 6] + sum(v[t - 5:t + 6]) + 0.5 * v[t + 6]) / 12
        if ma > 0:
            ratios[(m0 + t) % 12].append(v[t] / ma)
    if len(ratios) < 12:
        return None
    idx = [sum(ratios[c]) / len(ratios[c]) for c in range(12)]
    norm = sum(idx) / 12
    idx = [x / norm for x in idx]
    return {"index": [round(x, 4) for x in idx], "months": n, "years": round(n / 12, 1),
            "samples": min(len(ratios[c]) for c in range(12))}


# ---------------------------------------------------------------- outlook
def outlook(s, as_of, seasonal, horizon=8):
    """Likely range of the price level for each of the next `horizon` weeks.
    Centre = recent level adjusted by the usual seasonal movement; width = how much
    the 14-day price level has changed over the same horizon in the past."""
    i = s.upto(as_of)
    recent = s.window(as_of, 14)
    if len(recent) < 2:
        recent = s.e[max(0, i - 5):i]
    if not recent:
        return None
    level = mean(x["modal"] for x in recent)

    def lvl(t):
        w = s.window(t, 14)
        return mean(x["modal"] for x in w) if len(w) >= 2 else None

    samples = {h: [] for h in range(1, horizon + 1)}
    t = s.dates[0] + dt.timedelta(days=30)
    while t <= as_of - dt.timedelta(days=7):
        p0 = lvl(t)
        if p0:
            for h in samples:
                t2 = t + dt.timedelta(days=7 * h)
                if t2 <= as_of:
                    p1 = lvl(t2)
                    if p1:
                        samples[h].append(math.log(p1 / p0))
        t += dt.timedelta(days=7)

    weeks, band_method = [], "history"
    for h in range(1, horizon + 1):
        target = as_of + dt.timedelta(days=7 * h)
        f = 1.0
        if seasonal:
            f = seasonal["index"][target.month - 1] / seasonal["index"][as_of.month - 1]
        mid = level * f
        xs = sorted(samples[h])
        if len(xs) >= 20:
            med = quantile(xs, 0.5)
            lo_m, hi_m = math.exp(quantile(xs, 0.10) - med), math.exp(quantile(xs, 0.90) - med)
        else:
            band_method = "default"
            sigma = 0.06 * math.sqrt(h)
            lo_m, hi_m = math.exp(-1.28 * sigma), math.exp(1.28 * sigma)
        weeks.append({"week": h, "date": target.isoformat(), "low": rnd(mid * lo_m),
                      "mid": rnd(mid), "high": rnd(mid * hi_m)})
    return {"level": rnd(level), "weeks": weeks,
            "method": "seasonal" if seasonal else "flat", "band": band_method}


# ---------------------------------------------------------------- signal
def compute_signal(s, as_of, seasonal, msp=None):
    """Rule-based score. Positive = waiting may pay, negative = sell now.
    Reasons are returned as keys + numbers so the website can translate them."""
    st = make_stats(s, as_of)
    if st is None:
        return None
    reasons, score = [], 0.0

    mom = slope_pct_week(s.window(as_of, 14), as_of)
    if mom is not None:
        if mom >= 1.5:
            score += 1
            reasons.append({"k": "momentum_up", "v": round(mom, 1)})
        elif mom <= -1.5:
            score -= 1
            reasons.append({"k": "momentum_down", "v": round(mom, 1)})
        else:
            reasons.append({"k": "momentum_flat", "v": round(mom, 1)})

    if st["avg90"]:
        ratio = st["last"] / st["avg90"]
        if ratio >= 1.08:
            score -= 0.5
            reasons.append({"k": "above_avg90", "v": rnd((ratio - 1) * 100)})
        elif ratio <= 0.92:
            score += 0.5
            reasons.append({"k": "below_avg90", "v": rnd((1 - ratio) * 100)})
        else:
            reasons.append({"k": "near_avg90", "v": rnd((ratio - 1) * 100)})

    if seasonal:
        cur = seasonal["index"][as_of.month - 1]
        nxt = seasonal["index"][as_of.month % 12]
        r = nxt / cur
        if r >= 1.03:
            score += 1
            reasons.append({"k": "season_up", "v": round((r - 1) * 100, 1)})
        elif r <= 0.97:
            score -= 1
            reasons.append({"k": "season_down", "v": round((1 - r) * 100, 1)})
        else:
            reasons.append({"k": "season_flat", "v": round((r - 1) * 100, 1)})

    a7 = [x["arrivals"] for x in s.window(as_of, 7) if x["arrivals"] is not None]
    a90 = [x["arrivals"] for x in s.window(as_of, 90) if x["arrivals"] is not None]
    if len(a7) >= 2 and len(a90) >= 10 and mean(a90):
        ar = mean(a7) / mean(a90)
        if ar >= 1.3:
            score -= 0.5
            reasons.append({"k": "arrivals_high", "v": rnd((ar - 1) * 100)})
        elif ar <= 0.7:
            score += 0.5
            reasons.append({"k": "arrivals_low", "v": rnd((1 - ar) * 100)})

    if msp and st["last"] <= msp * 1.1:
        reasons.append({"k": "near_msp", "v": rnd(st["last"] / msp * 100)})

    label = "wait" if score >= 1.5 else "sell" if score <= -1.5 else "neutral"
    return {"score": round(score, 1), "label": label, "reasons": reasons}


# ---------------------------------------------------------------- back-test
def backtest(s, msp=None, step=7, min_hist=120, h1=5, h2=16):
    """Replay the signal on past dates using only data available at that date, and
    compare the price level 5-16 days later with the price at the time."""
    if len(s.e) < 200:
        return {"available": False}
    last = s.dates[-1]
    t = s.dates[0] + dt.timedelta(days=min_hist)
    results, cache = [], {}
    while t <= last - dt.timedelta(days=h2):
        i = s.upto(t)
        recent = s.e[max(0, i - 3):i]
        fut = s.between(t + dt.timedelta(days=h1 - 1), t + dt.timedelta(days=h2))
        if len(recent) >= 2 and (t - recent[-1]["date"]).days <= 7 and len(fut) >= 2:
            key = (t.year, t.month)
            if key not in cache:
                cut = dt.date(t.year, t.month, 1) - dt.timedelta(days=1)
                cache[key] = seasonal_index(s.e[:s.upto(cut)])
            sig = compute_signal(s, t, cache[key], msp)
            if sig:
                now = mean(x["modal"] for x in recent)
                gain = mean(x["modal"] for x in fut) / now - 1
                results.append((sig["label"], gain))
        t += dt.timedelta(days=step)
    if len(results) < 30:
        return {"available": False, "n": len(results)}
    gains = [g for _, g in results]
    out = {"available": True, "n": len(results),
           "base_up": round(sum(g > 0 for g in gains) / len(gains), 2),
           "base_avg": round(mean(gains) * 100, 1), "by": {}}
    for lab in ("wait", "sell", "neutral"):
        gs = [g for l, g in results if l == lab]
        if gs:
            hit = sum((g > 0) if lab == "wait" else (g < 0) for g in gs) / len(gs) if lab != "neutral" else None
            out["by"][lab] = {"n": len(gs), "avg": round(mean(gs) * 100, 1),
                              "hit": None if hit is None else round(hit, 2)}
    w, sl = out["by"].get("wait"), out["by"].get("sell")
    works = []
    # Deliberately strict: few cases + many markets tested = lucky streaks look like skill.
    if w and w["n"] >= 25 and w["hit"] >= 0.65 and w["avg"] - out["base_avg"] >= 0.5:
        works.append("wait")
    if sl and sl["n"] >= 25 and sl["hit"] >= 0.65 and out["base_avg"] - sl["avg"] >= 0.5:
        works.append("sell")
    out["works"] = works
    out["verdict"] = "edge" if works else "no_edge"
    return out


# ---------------------------------------------------------------- assemble
def analyse_series(entries, as_of, region_seasonal, msp, do_backtest=True):
    s = Series(entries)
    st = make_stats(s, as_of)
    if st is None:
        return None
    own = seasonal_index(s.e)
    seasonal, src = (own, "own") if own else ((region_seasonal, "region") if region_seasonal else (None, None))
    sig = compute_signal(s, as_of, seasonal, msp)
    bt = backtest(s, msp) if do_backtest else {"available": False}
    if sig:
        edge = bt.get("available") and bt.get("verdict") == "edge" and sig["label"] in bt.get("works", [])
        sig["confidence"] = "medium" if edge else "low"
    return {
        "stats": export_stats(st),
        "suspect_latest": latest_is_suspect(s.e),
        "stickiness": stickiness(s, as_of),
        "seasonal": None if not seasonal else {**seasonal, "source": src},
        "outlook": outlook(s, as_of, seasonal),
        "signal": sig,
        "backtest": bt,
    }


def pack_series(entries, as_of, days=400):
    cutoff = as_of - dt.timedelta(days=days)
    return [[e["date"].isoformat(), rnd(e["modal"]), rnd(e["min"]), rnd(e["max"]),
             None if e["arrivals"] is None else round(e["arrivals"], 1)]
            for e in entries if e["date"] > cutoff]


def process_crop(crop, msp_cfg, raw_dir):
    rows = read_csv(raw_path(crop["id"], raw_dir))
    lo, hi = crop["plausible"]
    by_market, report = clean_rows(rows, lo, hi)
    if not by_market:
        return None, report
    region = region_series(by_market)
    as_of = max(e["date"] for e in region)
    msp = None
    if crop.get("msp_key") and msp_cfg.get(crop["msp_key"]):
        msp = msp_cfg[crop["msp_key"]]["value"]

    region_res = analyse_series(region, as_of, None, msp)
    region_seasonal = None
    if region_res and region_res["seasonal"]:
        region_seasonal = {k: v for k, v in region_res["seasonal"].items() if k != "source"}

    markets = {}
    for name, entries in by_market.items():
        recent = [e for e in entries if e["date"] > as_of - dt.timedelta(days=365)]
        if len(recent) < 10 or entries[-1]["date"] < as_of - dt.timedelta(days=120):
            continue
        res = analyse_series(entries, entries[-1]["date"] if False else as_of, region_seasonal, msp,
                             do_backtest=len(entries) >= 300)
        if not res:
            continue
        res["name"] = name
        res["district"] = entries[-1]["district"]
        res["series"] = pack_series(entries, as_of)
        markets[slug(name)] = res

    region_res["series"] = pack_series(region, as_of)
    sticks = [m["stickiness"] for m in markets.values() if m["stickiness"] is not None]
    if sticks:   # the state-wide median moves whenever any market moves, so use the markets' own figures
        region_res["stickiness"] = round(sum(sticks) / len(sticks), 2)
    out = {"crop": crop["id"], "unit": "quintal", "as_of": as_of.isoformat(),
           "msp": ({"value": msp, **{k: msp_cfg[crop["msp_key"]][k] for k in ("season", "source", "checked")}}
                   if msp else None),
           "region": region_res, "markets": markets, "cleaning": report,
           "first_date": region[0]["date"].isoformat(), "observations": sum(len(v) for v in by_market.values())}
    return out, report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw-dir", default=RAW_DIR)
    ap.add_argument("--out-dir", default=SITE_DATA_DIR)
    ap.add_argument("--synthetic", action="store_true", help="mark outputs as demo data (not real prices)")
    args = ap.parse_args()

    state, crops = load_crops()
    msp_cfg = load_msp()
    meta_crops = []
    for crop in crops:
        out, report = process_crop(crop, msp_cfg, args.raw_dir)
        entry = {"id": crop["id"], "name_en": crop["name_en"], "name_ta": crop["name_ta"],
                 "has_data": out is not None, "default": bool(crop.get("default"))}
        if out:
            out["synthetic"] = bool(args.synthetic)
            out["generated"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
            save_json(os.path.join(args.out_dir, crop["id"] + ".json"), out)
            entry.update({"as_of": out["as_of"], "markets": len(out["markets"])})
            print("%s: %d observations, %d markets, as of %s, cleaning %s"
                  % (crop["id"], out["observations"], len(out["markets"]), out["as_of"], report))
        else:
            print("%s: no data yet" % crop["id"])
        meta_crops.append(entry)

    fetch_status = load_json(os.path.join(DATA_DIR, "fetch_status.json"))
    save_json(os.path.join(args.out_dir, "meta.json"), {
        "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "synthetic": bool(args.synthetic), "state": state, "crops": meta_crops,
        "fetch_status": None if args.synthetic else fetch_status})


if __name__ == "__main__":
    main()
