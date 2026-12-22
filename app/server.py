"""Inbox X-Ray + Canary Lab web app.

    uvicorn app.server:app

No login, no database, no model calls. Emails you paste are checked in memory and never
stored or logged. The Canary Lab only replays trials saved in data/runs.json.
"""
from __future__ import annotations

import asyncio
import json
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from parser import drill
from parser.faces import faces
from parser.xray import MAX_BYTES, xray
from phish import predict

ROOT = Path(__file__).resolve().parent.parent
STATIC, SAMPLES = ROOT / "app" / "static", ROOT / "samples"
RUNS, METRICS = ROOT / "data" / "runs.json", ROOT / "phish" / "metrics.json"
AI_METRICS = METRICS.with_name("ai_metrics.json")

app = FastAPI(title="Inbox X-Ray + Canary Lab", docs_url=None, redoc_url=None, openapi_url=None)

# The email preview inherits this policy, so an email can never load a tracking picture, run a
# script, send a form or open another page inside the preview. Inline styles stay allowed:
# without them, text the sender hid with CSS would wrongly show up as visible.
CSP = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; "
       "connect-src 'self'; frame-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'")


@app.middleware("http")
async def secure_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.update({"Content-Security-Policy": CSP, "X-Content-Type-Options": "nosniff",
                             "Referrer-Policy": "no-referrer", "Cache-Control": "no-cache"})
    return response


def _json(path: Path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


@app.get("/api/samples")
def samples() -> list[dict]:
    return _json(SAMPLES / "index.json") or []


@app.get("/api/samples/{sample_id}")
def sample(sample_id: str) -> dict:
    for s in samples():
        if s["id"] == sample_id:
            return {**s, "raw": (SAMPLES / s["file"]).read_text(encoding="utf-8")}
    raise HTTPException(404, "There is no sample with that name.")


async def _body(request: Request) -> bytes:
    data = b""
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "This email is larger than 1 MB. Remove attachments and try again.")
    if not data.strip():
        raise HTTPException(400, "Paste an email first.")
    return data


async def _run(fn, *args):
    try:
        return await asyncio.to_thread(fn, *args)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


@app.post("/api/xray")
async def check(request: Request) -> dict:
    """Body: the raw email (.eml, HTML or plain text)."""
    report = await _run(xray, await _body(request))
    # The scam model reads only what a person sees, so hidden text cannot push the score down.
    report["scam"] = predict.predict(f"{report['headers'].get('Subject', '')}\n{report['human_text']}")
    return report


@app.post("/api/faces")
async def many_faces(request: Request) -> dict:
    """The same email as seen now, forwarded (simulated), in dark mode, on a phone, and as an AI reads it."""
    return await _run(faces, await _body(request))


@app.get("/api/drill")
def new_drill() -> dict:
    return drill.kit()


@app.post("/api/drill")
async def drill_report(request: Request) -> dict:
    try:
        d = json.loads(await _body(request))
        codes, texts = dict(d["codes"]), [str(d.get(k) or "") for k in ("answer", "normal_answer", "received")]
    except (ValueError, KeyError, TypeError, AttributeError):
        raise HTTPException(400, "This request could not be read. Make a new drill email.") from None
    return await _run(drill.report, codes, *texts)


@app.get("/api/runs")
def runs():
    data = _json(RUNS)
    return data or JSONResponse({"missing": True, "models": [], "trials": []})


@app.get("/api/model")
def model_card():
    extra = _json(AI_METRICS)
    return {**(_json(METRICS) or {"missing": True}), **({"ai_wording": extra} if extra else {})}


@app.get("/")
def home() -> FileResponse:
    return FileResponse(STATIC / "index.html")


app.mount("/static", StaticFiles(directory=STATIC), name="static")
