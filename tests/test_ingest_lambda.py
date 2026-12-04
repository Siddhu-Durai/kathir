import base64
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "scripts"))

import common  # noqa: E402
import ingest_incoming  # noqa: E402

spec = importlib.util.spec_from_file_location("lam", os.path.join(ROOT, "aws", "lambda_function.py"))
lam = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lam)

COLS = lam.COLS


def payload(rows, source="aws-lambda-ap-south-1"):
    return {"fetched": "2026-12-04T15:00:00+00:00", "source": source, "resource": "rid", "state": "Tamil Nadu",
            "cols": COLS, "rows": rows}


def test_ingest_merges_deletes_and_reports(tmp_path):
    inc, raw = tmp_path / "inc", tmp_path / "raw"
    inc.mkdir()
    rows = [["04/12/2026", "Erode", "Perundurai", "Coconut", "Other", "FAQ", "3000", "3200", "3400", ""],
            ["04/12/2026", "Erode", "Kangeyam", "coconut", "Other", "FAQ", "30", "32", "34", ""],   # per-kg slip kept raw
            ["04/12/2026", "Erode", "Perundurai", "Copra", "Other", "FAQ", "11000", "11500", "12000", ""],
            ["04/12/2026", "X", "Y", "Unknown crop", "", "", "1", "1", "1", ""],
            ["bad date", "Erode", "Z", "Coconut", "", "", "1", "1", "1", ""]]
    (inc / "2026-12-04-1500.json").write_text(json.dumps(payload(rows)), encoding="utf-8")
    status_path = str(tmp_path / "status.json")
    st = ingest_incoming.process(str(inc), str(raw), status_path)
    assert st["ok"] and st["crops"]["coconut"]["fetched"] == 2 and st["crops"]["copra"]["fetched"] == 1
    assert not list(inc.glob("*.json"))                     # processed files removed
    coco = common.read_csv(str(raw / "coconut.csv"))
    assert {r["market"] for r in coco} == {"Perundurai", "Kangeyam"} and coco[0]["date"] == "2026-12-04"
    assert json.load(open(status_path))["source"] == "aws-lambda-ap-south-1"
    # running again on the same data does not duplicate rows
    (inc / "again.json").write_text(json.dumps(payload(rows)), encoding="utf-8")
    ingest_incoming.process(str(inc), str(raw), status_path)
    assert len(common.read_csv(str(raw / "coconut.csv"))) == 2


def test_ingest_no_files_and_bad_files(tmp_path):
    inc = tmp_path / "inc"
    inc.mkdir()
    assert ingest_incoming.process(str(inc), str(tmp_path / "r"), str(tmp_path / "s.json")) is None
    (inc / "junk.json").write_text("{}", encoding="utf-8")
    st = ingest_incoming.process(str(inc), str(tmp_path / "r"), str(tmp_path / "s.json"))
    assert st["ok"] is False


def test_lambda_pagination_and_commit(monkeypatch):
    calls, puts = [], []
    pages = {0: [{"Arrival_Date": "04/12/2026", "State": "Tamil Nadu", "District": "Erode", "Market": "A",
                  "Commodity": "Coconut", "Variety": "Other", "Grade": "FAQ", "Min_Price": "1", "Max_Price": "3",
                  "Modal_Price": "2"}] * 2,
             2: [{"Arrival_Date": "04/12/2026", "District": "Erode", "Market": "B", "Commodity": "Coconut",
                  "Min_Price": "1", "Max_Price": "3", "Modal_Price": "2"}]}

    def fake_http(url, headers=None, data=None, method="GET", tries=3, timeout=45):
        calls.append((method, url))
        if "api.data.gov.in" in url:
            off = int(url.split("offset=")[1].split("&")[0])
            return 200, json.dumps({"total": 3, "records": pages.get(off, [])}).encode()
        if method == "GET" and "config/crops.json" in url:
            cfg = {"state": "Tamil Nadu", "crops": [{"agmarknet_commodity": ["Coconut"]}]}
            return 200, json.dumps({"content": base64.b64encode(json.dumps(cfg).encode()).decode()}).encode()
        if method == "PUT":
            puts.append(json.loads(data.decode()))
            return 201, b"{}"
        raise AssertionError(url)

    monkeypatch.setattr(lam, "http", fake_http)
    for k, v in {"DATA_GOV_API_KEY": "k", "GITHUB_TOKEN": "t", "GITHUB_REPO": "me/repo"}.items():
        monkeypatch.setenv(k, v)
    out = lam.lambda_handler({}, None)
    assert out["ok"] and out["rows"] == 3 and out["per_commodity"] == {"Coconut": 3}
    saved = json.loads(base64.b64decode(puts[0]["content"]).decode())
    assert saved["cols"] == COLS and len(saved["rows"]) == 3 and saved["rows"][0][2] == "A"
    assert out["saved"].startswith("data/incoming/") and puts[0]["branch"] == "main"


def test_lambda_errors_are_clear(monkeypatch):
    monkeypatch.delenv("DATA_GOV_API_KEY", raising=False)
    try:
        lam.lambda_handler({}, None)
        assert False
    except RuntimeError as e:
        assert "DATA_GOV_API_KEY" in str(e)
    monkeypatch.setenv("DATA_GOV_API_KEY", "k")
    monkeypatch.setattr(lam, "http", lambda *a, **k: (200, json.dumps({"total": 0, "records": []}).encode()))
    try:
        lam.lambda_handler({"discover": False, "probe": False}, None)
        assert False
    except RuntimeError as e:
        assert "GITHUB_TOKEN" in str(e)
    monkeypatch.setenv("GITHUB_TOKEN", "t")
    monkeypatch.setenv("GITHUB_REPO", "me/repo")
    try:
        lam.lambda_handler({}, None)          # config read returns junk -> defaults, then zero rows
        assert False
    except RuntimeError as e:
        assert "no rows" in str(e)
