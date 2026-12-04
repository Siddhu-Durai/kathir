#!/usr/bin/env python3
"""Download the latest mandi prices from data.gov.in (Agmarknet) and add them to data/raw/<crop>.csv.

Needs a free API key in the environment variable DATA_GOV_API_KEY, or - when GitHub's servers
are blocked - the address and password of the Cloudflare relay (cloudflare/worker.js) in
KATHIR_PROXY_URL and KATHIR_PROXY_TOKEN; the relay holds the key itself.
The dataset id can be changed with DATA_GOV_RESOURCE_ID (or --resource) if the government
publishes a new one. Use --discover to print the commodity names the API currently
returns for Tamil Nadu, so config/crops.json can be matched exactly.

Writes data/fetch_status.json so the website can show when the last download worked.
Standard library only.
"""
import argparse
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DATA_DIR, load_crops, merge_csv, raw_path, save_json, parse_date  # noqa: E402

DEFAULT_RESOURCE = "9ef84268-d588-465a-a308-a864a43d0070"   # verify with --discover
BASE = "https://api.data.gov.in/resource/"

# Column names differ between dataset versions; first match wins.
ALIASES = {
    "date": ["Arrival_Date", "arrival_date", "Arrival Date", "Date", "date"],
    "district": ["District", "district"],
    "market": ["Market", "market"],
    "commodity": ["Commodity", "commodity"],
    "variety": ["Variety", "variety"],
    "grade": ["Grade", "grade"],
    "min": ["Min_Price", "min_price", "Min_x0020_Price", "min_x0020_price", "Min Price"],
    "max": ["Max_Price", "max_price", "Max_x0020_Price", "max_x0020_price", "Max Price"],
    "modal": ["Modal_Price", "modal_price", "Modal_x0020_Price", "modal_x0020_price", "Modal Price"],
    "arrivals": ["Arrivals", "arrivals", "Arrival_Quantity"],
}


def pick(rec, names):
    for n in names:
        if n in rec and rec[n] not in (None, ""):
            return rec[n]
    return ""


def normalise(rec):
    return {k: pick(rec, v) for k, v in ALIASES.items()}


def proxy():
    """(base_url, token) when the Cloudflare relay is configured, else (None, None)."""
    u = os.environ.get("KATHIR_PROXY_URL", "").strip().rstrip("/")
    t = os.environ.get("KATHIR_PROXY_TOKEN", "").strip()
    return (u, t) if u and t else (None, None)


def base_url():
    u, _ = proxy()
    return (u + "/resource/") if u else BASE


def get_json(url, tries=4):
    last = None
    _, token = proxy()
    headers = {"User-Agent": "farm-price-site/1.0"}
    if token and url.startswith(base_url()):
        headers["X-Kathir-Key"] = token
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = ""
            try:
                body = e.read().decode("utf-8", "replace")[:200]
            except Exception:
                pass
            last = "HTTP %s %s" % (e.code, body)
            if e.code < 500 and e.code != 429:      # wrong key / forbidden: retrying will not help
                break
            time.sleep(3 * (i + 1))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            last = e
            time.sleep(3 * (i + 1))
    raise RuntimeError("request failed: %s" % (last,))


# The API's filter name depends on the dataset version. Try the known spellings and keep the first
# one that really narrows the data to the wanted state (a wrong name is silently ignored by some
# versions, which would return every state, so the answer is checked).
FILTER_STYLES = (("state.keyword", "commodity.keyword"), ("state", "commodity"), ("State", "Commodity"))
_FILTERS = {}


def filter_keys(resource, key, state):
    if resource in _FILTERS:
        return _FILTERS[resource]
    for sk, ck in FILTER_STYLES:
        q = {"api-key": key, "format": "json", "limit": 5, "offset": 0, "filters[%s]" % sk: state}
        try:
            data = get_json(base_url() + resource + "?" + urllib.parse.urlencode(q))
        except RuntimeError:
            continue
        recs = data.get("records") or []
        if recs and all(str(pick(r, ["State", "state"])).strip().lower() == state.lower() for r in recs):
            _FILTERS[resource] = (sk, ck)
            return _FILTERS[resource]
    _FILTERS[resource] = FILTER_STYLES[0]
    return _FILTERS[resource]


def fetch_records(resource, key, state, commodity=None, page=500, max_pages=60):
    sk, ck = filter_keys(resource, key, state)
    out, offset = [], 0
    for _ in range(max_pages):
        q = {"api-key": key, "format": "json", "limit": page, "offset": offset,
             "filters[%s]" % sk: state}
        if commodity:
            q["filters[%s]" % ck] = commodity
        data = get_json(base_url() + resource + "?" + urllib.parse.urlencode(q))
        recs = data.get("records") or []
        out.extend(recs)
        total = int(data.get("total") or 0)
        offset += len(recs)
        if not recs or offset >= total:
            break
    return out


def diagnose(resource, key, state):
    """Print what the API returns, so a wrong name or an empty answer is easy to see."""
    sk, ck = filter_keys(resource, key, state)
    print("state filter that works: filters[%s]" % sk)
    q = {"api-key": key, "format": "json", "limit": 1, "offset": 0, "filters[%s]" % sk: state}
    data = get_json(base_url() + resource + "?" + urllib.parse.urlencode(q))
    print("title:", data.get("title"), "| updated:", data.get("updated_date"))
    print("records for %s: %s" % (state, data.get("total")))
    recs = data.get("records") or []
    if recs:
        print("column names:", ", ".join(sorted(recs[0].keys())))
        print("sample record:", json.dumps(recs[0], ensure_ascii=False))
    else:
        print("NO RECORDS for this state with any filter spelling. Raw answer starts:",
              json.dumps({k: data.get(k) for k in ("status", "message", "total", "count")}))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--discover", action="store_true", help="list commodity names returned for the state")
    ap.add_argument("--resource", default=os.environ.get("DATA_GOV_RESOURCE_ID", DEFAULT_RESOURCE))
    ap.add_argument("--raw-dir", default=None)
    args = ap.parse_args()

    key = os.environ.get("DATA_GOV_API_KEY", "").strip()
    if proxy()[0]:
        key = key or "set-by-relay"      # the relay adds the real key
    state, crops = load_crops()
    status = {"time": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
              "resource": args.resource, "source": "relay" if proxy()[0] else "direct", "ok": False, "crops": {}, "error": None}

    if not key:
        status["error"] = "DATA_GOV_API_KEY is not set"
        save_json(os.path.join(DATA_DIR, "fetch_status.json"), status)
        print("ERROR: set KATHIR_PROXY_URL + KATHIR_PROXY_TOKEN (or DATA_GOV_API_KEY) as repository secrets.", file=sys.stderr)
        return 2

    try:
        if args.discover:
            diagnose(args.resource, key, state)
            names = {}
            for r in fetch_records(args.resource, key, state, page=500, max_pages=20):
                n = normalise(r)["commodity"]
                names[n] = names.get(n, 0) + 1
            for n, c in sorted(names.items()):
                print("%-40s %d records" % (n, c))
            return 0

        any_ok = False
        for crop in crops:
            recs = []
            for name in crop["agmarknet_commodity"]:
                try:
                    recs += fetch_records(args.resource, key, state, commodity=name)
                except RuntimeError as e:
                    status["crops"][crop["id"]] = {"error": str(e)}
                    print("%s (%s): FAILED %s" % (crop["id"], name, e), file=sys.stderr)
            rows = [normalise(r) for r in recs]
            rows = [r for r in rows if parse_date(r["date"])]
            for r in rows:
                r["date"] = parse_date(r["date"]).isoformat()
            if rows:
                changed, total = merge_csv(raw_path(crop["id"], args.raw_dir), rows)
                newest = max(r["date"] for r in rows)
                status["crops"][crop["id"]] = {"fetched": len(rows), "changed": changed,
                                               "newest": newest, "total_rows": total}
                any_ok = True
                print("%s: fetched %d rows, %d new/changed, newest %s" % (crop["id"], len(rows), changed, newest))
            elif crop["id"] not in status["crops"]:
                status["crops"][crop["id"]] = {"fetched": 0}
                print("%s: no rows returned (check commodity name with --discover)" % crop["id"])
        status["ok"] = any_ok
    except Exception as e:  # keep the site alive with older data; record why
        status["error"] = str(e)
        print("ERROR:", e, file=sys.stderr)

    save_json(os.path.join(DATA_DIR, "fetch_status.json"), status)
    return 0   # never fail the workflow: the site shows how old the data is


if __name__ == "__main__":
    sys.exit(main())
