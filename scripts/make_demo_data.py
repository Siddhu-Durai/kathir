#!/usr/bin/env python3
"""Create SYNTHETIC (made-up) price files for testing and for the website's ?demo=1 preview.

The numbers are random and have NO relation to real prices. Output is always marked
synthetic so the website shows a warning banner. Never mix this with real data:
it writes only to the folders you pass in.
"""
import argparse
import csv
import datetime as dt
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import FIELDS  # noqa: E402

MARKETS = [("Erode", "Erode"), ("Perundurai", "Erode"), ("Pollachi", "Coimbatore"),
           ("Tiruppur", "Tiruppur"), ("Thanjavur", "Thanjavur")]


def generate(path, end, years=5, base=2800.0, seed=1, dirty=True):
    rnd = random.Random(seed)
    start = end - dt.timedelta(days=int(365 * years))
    rows = []
    level = {m: base * rnd.uniform(0.95, 1.05) for m, _ in MARKETS}
    d = start
    held = {}
    while d <= end:
        doy = d.timetuple().tm_yday
        season = 1 + 0.12 * math.sin(2 * math.pi * (doy - 60) / 365)
        trend = 1 + 0.05 * (d - start).days / 365
        for m, dist in MARKETS:
            if rnd.random() < 0.25:        # market closed / no report that day
                continue
            level[m] *= math.exp(rnd.gauss(0, 0.004))
            if m in held and rnd.random() < 0.6:   # sticky prices
                modal = held[m]
            else:
                modal = round(level[m] * season * trend, -1)
                held[m] = modal
            row = {"date": d.isoformat(), "district": dist, "market": m, "commodity": "Coconut",
                   "variety": "Other", "grade": "FAQ", "min": round(modal * 0.93, -1),
                   "modal": modal, "max": round(modal * 1.07, -1),
                   "arrivals": round(rnd.uniform(5, 40), 1)}
            rows.append(row)
        d += dt.timedelta(days=1)
    if dirty:   # sprinkle the mistakes the real data has
        for r in rnd.sample(rows, max(3, len(rows) // 400)):
            r["modal"], r["min"], r["max"] = r["modal"] / 100, r["min"] / 100, r["max"] / 100   # per-kg slip
        for r in rnd.sample(rows, max(3, len(rows) // 500)):
            r["modal"] = r["modal"] * 5                                                         # spike
            r["max"] = r["modal"] * 1.05
        for r in rnd.sample(rows, max(3, len(rows) // 600)):
            r["min"], r["max"] = r["max"], r["min"]                                             # swapped
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)
    return len(rows)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw-dir", required=True)
    ap.add_argument("--end", default=dt.date.today().isoformat())
    ap.add_argument("--years", type=float, default=5)
    a = ap.parse_args()
    end = dt.date.fromisoformat(a.end)
    for i, (cid, base) in enumerate([("coconut", 2800), ("copra", 11000), ("turmeric", 8500)]):
        n = generate(os.path.join(a.raw_dir, cid + ".csv"), end, a.years, base, seed=i + 1)
        print(cid, n, "synthetic rows")
