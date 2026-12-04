"""Shared helpers: paths, config, CSV storage, parsing. Standard library only."""
import csv
import datetime as dt
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_DIR = os.path.join(ROOT, "config")
DATA_DIR = os.path.join(ROOT, "data")
RAW_DIR = os.path.join(DATA_DIR, "raw")
SITE_DATA_DIR = os.path.join(ROOT, "docs", "data")

FIELDS = ["date", "district", "market", "commodity", "variety", "grade",
          "min", "modal", "max", "arrivals"]


def load_json(path, default=None):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def save_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def load_crops():
    cfg = load_json(os.path.join(CONFIG_DIR, "crops.json"))
    return cfg["state"], cfg["crops"]


def load_msp():
    return load_json(os.path.join(CONFIG_DIR, "msp.json"), {})


_DATE_FORMATS = ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%d %b %Y", "%d-%b-%Y", "%Y/%m/%d", "%m/%d/%Y")


def parse_date(value):
    """Return a date or None. Day-first formats are tried before month-first."""
    if isinstance(value, dt.date):
        return value
    s = str(value or "").strip()
    if not s:
        return None
    s = s.split("T")[0].split(" 00:")[0]
    for fmt in _DATE_FORMATS:
        try:
            return dt.datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


def to_float(value):
    if value is None:
        return None
    s = str(value).strip().replace(",", "")
    if s == "" or s.upper() in ("NA", "N/A", "NAN", "-", "NULL", "NONE"):
        return None
    try:
        x = float(s)
    except ValueError:
        return None
    if x != x:  # NaN
        return None
    return x


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-")


def raw_path(crop_id, raw_dir=None):
    return os.path.join(raw_dir or RAW_DIR, crop_id + ".csv")


def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, "r", encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(path, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


def _key(r):
    return (str(r.get("date")), str(r.get("market", "")).strip().lower(),
            str(r.get("variety", "")).strip().lower(), str(r.get("grade", "")).strip().lower())


def merge_csv(path, new_rows):
    """Add rows to a crop CSV, replacing rows with the same date/market/variety/grade.
    Returns (rows_added_or_updated, total_rows)."""
    existing = {_key(r): r for r in read_csv(path)}
    changed = 0
    for r in new_rows:
        row = {k: ("" if r.get(k) is None else r.get(k)) for k in FIELDS}
        row["date"] = str(row["date"])
        k = _key(row)
        old = existing.get(k)
        if old is None or any(str(old.get(f, "")) != str(row.get(f, "")) for f in FIELDS):
            changed += 1
        existing[k] = row
    rows = sorted(existing.values(), key=lambda r: (r["date"], r["market"]))
    write_csv(path, rows)
    return changed, len(rows)
