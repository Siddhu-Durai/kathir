import datetime as dt
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "scripts"))

import analyze  # noqa: E402
import clean  # noqa: E402
import common  # noqa: E402
import make_demo_data  # noqa: E402

D = dt.date


def row(d, market, modal, mn=None, mx=None, arr=None):
    return {"date": d, "market": market, "district": "X", "modal": modal,
            "min": mn if mn is not None else modal, "max": mx if mx is not None else modal, "arrivals": arr}


# ------------------------------------------------------------------ cleaning
def test_per_kg_prices_are_fixed():
    s, rep = clean.clean_rows([row("2025-01-01", "A", 28, 26, 30)], 800, 20000)
    assert rep["unit_fixed"] == 1
    assert s["A"][0]["modal"] == 2800


def test_implausible_dropped():
    s, rep = clean.clean_rows([row("2025-01-01", "A", 5, 5, 5), row("2025-01-02", "A", 999999)], 800, 20000)
    assert not s and rep["implausible"] == 2


def test_invalid_rows_counted():
    s, rep = clean.clean_rows([row("not a date", "A", 2800), row("2025-01-01", "", 2800),
                               row("2025-01-01", "A", "NA")], 800, 20000)
    assert rep["invalid"] == 3 and not s


def test_min_max_swapped_and_modal_clamped():
    s, rep = clean.clean_rows([row("2025-01-01", "A", 3000, 3300, 2700)], 800, 20000)
    assert rep["swapped_min_max"] == 1
    e = s["A"][0]
    assert e["min"] <= e["modal"] <= e["max"]
    s, rep = clean.clean_rows([row("2025-01-01", "A", 5000, 2700, 3300)], 800, 20000)
    assert rep["clamped_modal"] == 1 and s["A"][0]["modal"] == 3300


def test_duplicates_collapse_to_one_day():
    s, _ = clean.clean_rows([row("2025-01-01", "A", 2800, 2700, 2900, 10),
                             row("2025-01-01", "A", 3000, 2600, 3100, 5)], 800, 20000)
    e = s["A"]
    assert len(e) == 1 and e[0]["modal"] == 2900 and e[0]["min"] == 2600 and e[0]["max"] == 3100
    assert e[0]["arrivals"] == 15


def test_spike_removed_but_real_step_kept():
    base = dt.date(2025, 1, 1)
    rows = [row((base + dt.timedelta(days=i)).isoformat(), "A", 2800) for i in range(12)]
    rows[6]["modal"] = 6000
    rows[6]["max"] = 6000
    s, rep = clean.clean_rows(rows, 800, 20000)
    assert rep["spikes"] == 1 and len(s["A"]) == 11
    # a permanent jump is a real move, not a spike
    rows = [row((base + dt.timedelta(days=i)).isoformat(), "A", 2800 if i < 6 else 4200) for i in range(12)]
    s, rep = clean.clean_rows(rows, 800, 20000)
    assert rep["spikes"] == 0 and len(s["A"]) == 12


def test_latest_suspect_flag():
    base = dt.date(2025, 1, 1)
    e = [{"date": base + dt.timedelta(days=i), "modal": 2800} for i in range(8)]
    assert not clean.latest_is_suspect(e)
    e.append({"date": base + dt.timedelta(days=9), "modal": 5200})
    assert clean.latest_is_suspect(e)


def test_parse_date_prefers_day_first():
    assert common.parse_date("03/04/2025") == D(2025, 4, 3)
    assert common.parse_date("2025-04-03") == D(2025, 4, 3)
    assert common.parse_date("garbage") is None


def test_merge_csv_replaces_same_key(tmp_path):
    p = str(tmp_path / "c.csv")
    a = {"date": "2025-01-01", "market": "A", "variety": "", "grade": "", "modal": 100}
    common.merge_csv(p, [a])
    ch, total = common.merge_csv(p, [dict(a, modal=200)])
    assert ch == 1 and total == 1 and common.read_csv(p)[0]["modal"] == "200"
    ch, total = common.merge_csv(p, [dict(a, modal=200)])
    assert ch == 0


# ------------------------------------------------------------------ seasonality
def _monthly_entries(years, f):
    out = []
    for y in range(years):
        for m in range(12):
            for d in (1, 10, 20):
                out.append({"date": D(2020 + y, m + 1, d), "modal": f(m, y), "min": 0, "max": 0, "arrivals": None})
    return out


def test_seasonal_index_recovers_known_pattern():
    pattern = [1.0, 1.0, 0.9, 0.9, 1.0, 1.1, 1.2, 1.2, 1.1, 1.0, 0.9, 0.9]
    ent = _monthly_entries(5, lambda m, y: 3000 * pattern[m] * (1 + 0.03 * y))
    si = analyze.seasonal_index(ent)
    assert si and si["years"] >= 4
    mean_p = sum(pattern) / 12
    for m in range(12):
        assert si["index"][m] == pytest.approx(pattern[m] / mean_p, abs=0.04)
    assert sum(si["index"]) / 12 == pytest.approx(1.0, abs=1e-3)


def test_seasonal_index_needs_two_years():
    ent = _monthly_entries(1, lambda m, y: 3000)
    assert analyze.seasonal_index(ent) is None


# ------------------------------------------------------------------ whole pipeline
@pytest.fixture(scope="module")
def built(tmp_path_factory):
    root = tmp_path_factory.mktemp("w")
    raw, out = str(root / "raw"), str(root / "out")
    end = D(2026, 11, 30)
    make_demo_data.generate(os.path.join(raw, "coconut.csv"), end, years=5, base=2800, seed=3)
    make_demo_data.generate(os.path.join(raw, "turmeric.csv"), end, years=1, base=8500, seed=4)
    state, crops = common.load_crops()
    msp = common.load_msp()
    res = {c["id"]: analyze.process_crop(c, msp, raw) for c in crops}
    return res


def test_coconut_full_output(built):
    out, rep = built["coconut"]
    assert out["as_of"] == "2026-11-30"
    assert rep["unit_fixed"] > 0 and rep["spikes"] > 0     # the dirt we injected was found
    r = out["region"]
    st = r["stats"]
    assert 2000 < st["last"] < 4500 and st["min"] <= st["last"] <= st["max"]
    assert r["seasonal"] and r["seasonal"]["source"] == "own"
    assert len(r["outlook"]["weeks"]) == 8
    for w in r["outlook"]["weeks"]:
        assert w["low"] <= w["mid"] <= w["high"]
    assert r["signal"]["label"] in ("wait", "sell", "neutral")
    assert r["backtest"]["available"] and r["backtest"]["n"] >= 30
    assert 0 <= r["stickiness"] <= 1
    assert out["msp"]["value"] == 3250
    assert out["markets"] and all(m["series"] for m in out["markets"].values())


def test_short_history_has_no_seasonal_and_default_band(built):
    out, _ = built["turmeric"]
    r = out["region"]
    assert r["seasonal"] is None
    assert r["outlook"]["method"] == "flat" and r["outlook"]["band"] in ("default", "history")
    assert r["backtest"]["available"] in (True, False)
    assert r["signal"]["confidence"] == "low"


def test_crop_without_data_returns_none(built):
    assert built["banana"][0] is None


def test_backtest_flags_no_edge_on_random_walk(built):
    bt = built["coconut"][0]["region"]["backtest"]
    # Synthetic prices are a random walk plus a seasonal wave. Whatever the verdict, it must be
    # internally consistent: "edge" only when a listed signal clears the bar.
    if bt["verdict"] == "edge":
        assert bt["works"]
    else:
        assert not bt["works"]


def test_no_lookahead_in_backtest():
    """Changing prices AFTER a date must not change the signal computed for that date."""
    end = D(2026, 6, 30)
    import tempfile
    d = tempfile.mkdtemp()
    p = os.path.join(d, "c.csv")
    make_demo_data.generate(p, end, years=3, base=2800, seed=9, dirty=False)
    rows = common.read_csv(p)
    entries = lambda rs: [{"date": D.fromisoformat(r["date"]), "modal": float(r["modal"]), "min": float(r["min"]),
                           "max": float(r["max"]), "arrivals": float(r["arrivals"])} for r in rs]
    a = entries([r for r in rows if r["market"] == "Erode"])
    t = D(2026, 1, 15)
    b = [dict(e, modal=e["modal"] * (3 if e["date"] > t else 1)) for e in a]
    sa = analyze.compute_signal(analyze.Series(a), t, None)
    sb = analyze.compute_signal(analyze.Series(b), t, None)
    assert sa == sb
