#!/usr/bin/env python3
"""Import historical price files (CSV) into data/raw/<crop>.csv.

Put downloaded files in data/history_import/<crop id>/ (for example data/history_import/coconut/)
and run:   python scripts/import_history.py

Column names are matched flexibly (Arrival_Date / Date, Market / Market Name, Min Price,
Max Price, Modal Price ...). Prices must be in Rs per quintal. Files can come from the
Agmarknet website or from the CEDA/Ashoka agricultural market data portal; check each
site's terms of use before publishing data you did not collect yourself.
"""
import argparse
import csv
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DATA_DIR, load_crops, merge_csv, parse_date, raw_path  # noqa: E402

HIST = os.path.join(DATA_DIR, "history_import")

ALIASES = {
    "date": ["arrival_date", "date", "price date", "arrival date", "reported date"],
    "district": ["district", "district name"],
    "market": ["market", "market name", "mandi"],
    "commodity": ["commodity", "commodity name"],
    "variety": ["variety"],
    "grade": ["grade"],
    "min": ["min_price", "min price", "minimum price", "min"],
    "max": ["max_price", "max price", "maximum price", "max"],
    "modal": ["modal_price", "modal price", "modal", "modal price (rs./quintal)"],
    "arrivals": ["arrivals", "arrival", "arrivals (tonnes)", "arrival_quantity", "qty"],
}


def map_columns(header):
    low = {h.strip().lower(): h for h in header}
    return {k: next((low[a] for a in v if a in low), None) for k, v in ALIASES.items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=HIST)
    ap.add_argument("--raw-dir", default=None)
    args = ap.parse_args()
    _, crops = load_crops()
    total_files = 0
    for crop in crops:
        folder = os.path.join(args.dir, crop["id"])
        if not os.path.isdir(folder):
            continue
        for fn in sorted(os.listdir(folder)):
            if not fn.lower().endswith(".csv"):
                continue
            path = os.path.join(folder, fn)
            with open(path, "r", encoding="utf-8-sig", newline="") as f:
                rd = csv.DictReader(f)
                cols = map_columns(rd.fieldnames or [])
                if not cols["date"] or not cols["modal"] or not cols["market"]:
                    print("SKIP %s: needs date, market and modal price columns (found %s)"
                          % (path, rd.fieldnames), file=sys.stderr)
                    continue
                rows = []
                for rec in rd:
                    row = {k: (rec.get(c) if c else "") for k, c in cols.items()}
                    d = parse_date(row["date"])
                    if d is None:
                        continue
                    row["date"] = d.isoformat()
                    rows.append(row)
            changed, total = merge_csv(raw_path(crop["id"], args.raw_dir), rows)
            total_files += 1
            print("%s <- %s: %d rows read, %d new/changed, %d total" % (crop["id"], fn, len(rows), changed, total))
    if not total_files:
        print("No history files found under %s/<crop id>/*.csv" % args.dir)


if __name__ == "__main__":
    main()
