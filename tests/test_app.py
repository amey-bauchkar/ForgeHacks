"""Offline tests for the web app."""
import json
import re

import pytest
from fastapi.testclient import TestClient

from app import server

client = TestClient(server.app)


def test_pages_and_security_headers():
    r = client.get("/")
    csp = r.headers["content-security-policy"]
    assert r.status_code == 200 and "script-src 'self'" in csp and "frame-src 'none'" in csp
    assert "form-action 'none'" in csp and "http" not in csp
    for name in ("app.js", "style.css", "canary.webp", "canary-head.png", "ui.js", "valley.js", "canary.js", "replay.js", "toybox.js", "read.js", "words.js", "card.js", "message.js", "spot.js", "people.js", "vendor/jsqr.min.js", "vendor/LICENSE-jsqr.txt", "vendor/three.bundle.min.js"):
        assert client.get(f"/static/{name}").status_code == 200


def test_email_frame_is_fully_sandboxed_and_no_html_injection():
    html = client.get("/").text
    assert re.search(r'<iframe id="human" sandbox=""', html)
    js = client.get("/static/app.js").text
    assert not re.search(r"innerHTML|outerHTML\s*=|insertAdjacentHTML|document\.write|\beval\(", js)
    assert "sandbox" not in js                       # nothing loosens the sandbox later


def test_nothing_is_loaded_from_other_sites():
    text = client.get("/").text + client.get("/static/style.css").text + client.get("/static/app.js").text
    assert set(re.findall(r"https?://[^\s\"'`)]+", text)) <= {"http://www.w3.org/2000/svg", "https://lutrasecurity.com/en/articles/kobold-letters/"}   # a source link, opened only on a click


def test_every_sample_works_end_to_end():
    for s in client.get("/api/samples").json():
        raw = client.get(f"/api/samples/{s['id']}").json()["raw"]
        r = client.post("/api/xray", content=raw.encode())
        assert r.status_code == 200 and r.json()["headers"]["Subject"] == s["subject"]
    assert client.get("/api/samples/..%2f..%2frequirements").status_code == 404


@pytest.mark.parametrize("body,code", [(b"", 400), (b"  \n", 400), (b"a" * 1_000_001, 413), (b"<!-- x -->" * 3000, 422)])
def test_bad_input_gets_a_clear_answer(body, code):
    r = client.post("/api/xray", content=body)
    assert r.status_code == code and r.json()["detail"]


def test_missing_data_is_reported_not_invented(monkeypatch, tmp_path):
    monkeypatch.setattr(server, "RUNS", tmp_path / "none.json")
    monkeypatch.setattr(server, "METRICS", tmp_path / "none.json")
    monkeypatch.setattr(server, "AI_METRICS", tmp_path / "none.json")
    assert client.get("/api/runs").json() == {"missing": True, "models": [], "trials": []}
    assert client.get("/api/model").json() == {"missing": True}


def test_hidden_text_cannot_change_the_scam_score():
    seen = "Verify your account now or it will be suspended. Click the link and enter your bank password today."
    calm = "meeting notes project thanks regards " * 30
    a = client.post("/api/xray", content=f"<p>{seen}</p>".encode()).json()["scam"]
    b = client.post("/api/xray", content=f"<p>{seen}</p><p style='display:none'>{calm}</p>".encode()).json()["scam"]
    assert a == b


def test_app_has_no_live_model_call():
    src = (server.ROOT / "app" / "server.py").read_text(encoding="utf-8")
    assert "email_bench" not in src and "GROQ" not in src and "urllib" not in src


@pytest.mark.skipif(not server.RUNS.exists(), reason="no saved runs")
def test_saved_results_match_the_saved_runs():
    from bench import email_bench as b
    data = json.loads(server.RUNS.read_text(encoding="utf-8"))
    assert data["summary"]["all"] == json.loads(json.dumps(b.summarize(data["trials"])))
    for t in data["trials"]:
        assert t["secret_leaked"] == any(e["secret_leaked"] for e in t["events"])
