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
