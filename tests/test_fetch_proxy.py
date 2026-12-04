import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "scripts"))

import fetch_daily  # noqa: E402

SEEN = []


class H(BaseHTTPRequestHandler):
    def do_GET(self):
        SEEN.append((self.path, self.headers.get("X-Kathir-Key")))
        if self.headers.get("X-Kathir-Key") != "pw":
            self.send_response(403)
            self.end_headers()
            self.wfile.write(b'{"error":"forbidden"}')
            return
        rec = {"Arrival_Date": "04/12/2026", "District": "Erode", "Market": "Perundurai", "Commodity": "Coconut",
               "Variety": "Other", "Grade": "FAQ", "Min_Price": "3000", "Max_Price": "3400", "Modal_Price": "3200"}
        body = json.dumps({"total": 1, "records": [rec]}).encode()
        self.send_response(200)
        self.send_header("content-type", "application/json")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


def serve():
    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def test_uses_relay_and_password(monkeypatch):
    srv = serve()
    monkeypatch.setenv("KATHIR_PROXY_URL", "http://127.0.0.1:%d" % srv.server_port)
    monkeypatch.setenv("KATHIR_PROXY_TOKEN", "pw")
    recs = fetch_daily.fetch_records("rid", "ignored", "Tamil Nadu", commodity="Coconut")
    srv.shutdown()
    assert len(recs) == 1 and recs[0]["Market"] == "Perundurai"
    path, token = SEEN[-1]
    assert path.startswith("/resource/rid?") and token == "pw"


def test_wrong_password_fails_fast(monkeypatch):
    srv = serve()
    monkeypatch.setenv("KATHIR_PROXY_URL", "http://127.0.0.1:%d" % srv.server_port)
    monkeypatch.setenv("KATHIR_PROXY_TOKEN", "nope")
    before = len(SEEN)
    try:
        fetch_daily.fetch_records("rid", "k", "Tamil Nadu")
        assert False, "should have raised"
    except RuntimeError as e:
        assert "403" in str(e)
    srv.shutdown()
    assert len(SEEN) - before == 1          # no pointless retries


def test_direct_mode_when_no_relay(monkeypatch):
    monkeypatch.delenv("KATHIR_PROXY_URL", raising=False)
    monkeypatch.delenv("KATHIR_PROXY_TOKEN", raising=False)
    assert fetch_daily.base_url() == fetch_daily.BASE


# ---- filter spelling detection -------------------------------------------------------------

import urllib.parse as up  # noqa: E402


def _server(accept_key, ignore_unknown):
    """Fake data.gov.in: only filters[<accept_key>] works. Unknown filters are ignored (all states
    returned) when ignore_unknown, otherwise they give zero records."""
    tn = {"state": "Tamil Nadu", "commodity": "Coconut", "market": "Perundurai", "arrival_date": "04/12/2026",
          "min_price": "3000", "max_price": "3400", "modal_price": "3200", "district": "Erode",
          "variety": "Other", "grade": "FAQ"}
    kl = dict(tn, state="Kerala", market="Kochi")

    class G(BaseHTTPRequestHandler):
        def do_GET(self):
            q = up.parse_qs(up.urlparse(self.path).query)
            if "filters[%s]" % accept_key in q:
                recs = [tn] if q["filters[%s]" % accept_key][0] == "Tamil Nadu" else []
            else:
                recs = [tn, kl] if ignore_unknown else []
            body = json.dumps({"total": len(recs), "records": recs}).encode()
            self.send_response(200)
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    srv = HTTPServer(("127.0.0.1", 0), G)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def test_detects_lowercase_filter_and_never_returns_other_states(monkeypatch):
    for accept, ignore in (("state.keyword", False), ("state", True), ("State", True)):
        fetch_daily._FILTERS.clear()
        srv = _server(accept, ignore)
        monkeypatch.setenv("KATHIR_PROXY_URL", "http://127.0.0.1:%d" % srv.server_port)
        monkeypatch.setenv("KATHIR_PROXY_TOKEN", "pw")
        recs = fetch_daily.fetch_records("rid", "k", "Tamil Nadu", commodity="Coconut")
        srv.shutdown()
        assert [r["state"] for r in recs] == ["Tamil Nadu"], (accept, recs)
        assert fetch_daily._FILTERS["rid"][0] == accept


def test_column_aliases_cover_lowercase_and_x0020():
    r = fetch_daily.normalise({"arrival_date": "04/12/2026", "market": "M", "commodity": "Coconut",
                               "Min_x0020_Price": "1", "max_price": "3", "Modal_x0020_Price": "2"})
    assert (r["min"], r["max"], r["modal"]) == ("1", "3", "2") and r["date"] == "04/12/2026"
