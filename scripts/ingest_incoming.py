#!/usr/bin/env python3
"""Merge price files that the India-side downloader (aws/lambda_function.py) left in
data/incoming/ into data/raw/<crop>.csv, then remove the processed files.

Also writes data/fetch_status.json so the website can show whether the last download worked.
Standard library only.
"""
import argparse
import datetime as dt
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DATA_DIR, FIELDS, load_crops, load_json, merge_csv, parse_date, raw_path, save_json  # noqa: E402

INCOMING = os.path.join(DATA_DIR, "incoming")


def process(incoming_dir, raw_dir=None, status_path=None, delete=True):
    _, crops = load_crops()
    by_name = {}
    for c in crops:
        for n in c["agmarknet_commodity"]:
            by_name[n.strip().lower()] = c["id"]
    files = sorted(glob.glob(os.path.join(incoming_dir, "*.json")))
    if not files:
        print("No new files in %s" % incoming_dir)
        return None

    per_crop, sources, resource = {}, set(), None
    for fn in files:
        data = load_json(fn)
        if not data or "rows" not in data:
            print("SKIP %s: not a price file" % fn, file=sys.stderr)
            continue
        cols = data.get("cols") or FIELDS
        sources.add(data.get("source", ""))
        resource = data.get("resource", resource)
        buckets = {}
        for r in data["rows"]:
            rec = dict(zip(cols, r))
            cid = by_name.get(str(rec.get("commodity", "")).strip().lower())
            d = parse_date(rec.get("date"))
            if not cid or d is None:
                continue
            rec["date"] = d.isoformat()
            buckets.setdefault(cid, []).append(rec)
        for cid, rows in buckets.items():
            changed, total = merge_csv(raw_path(cid, raw_dir), rows)
            s = per_crop.setdefault(cid, {"fetched": 0, "changed": 0, "newest": ""})
            s["fetched"] += len(rows)
            s["changed"] += changed
            s["newest"] = max(s["newest"], max(r["date"] for r in rows))
            s["total_rows"] = total
        if delete:
            os.remove(fn)

    status = {"time": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
              "resource": resource, "source": ", ".join(sorted(x for x in sources if x)),
              "ok": bool(per_crop), "crops": per_crop, "error": None if per_crop else "no rows matched crops.json"}
    save_json(status_path or os.path.join(DATA_DIR, "fetch_status.json"), status)
    for cid, s in per_crop.items():
        print("%s: %d rows, %d new/changed, newest %s" % (cid, s["fetched"], s["changed"], s["newest"]))
    if not per_crop:
        print("Files were read but no rows matched any crop in config/crops.json "
              "(check the commodity names)", file=sys.stderr)
    return status


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=INCOMING)
    ap.add_argument("--raw-dir", default=None)
    a = ap.parse_args()
    process(a.dir, a.raw_dir)
