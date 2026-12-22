"""Scam check: a small word-based model (TF-IDF + logistic regression).

The model is stored as readable JSON, not a pickle, so loading it cannot run code and
anyone can inspect every word weight. At run time only the Python standard library is needed.
"""
from __future__ import annotations

import functools
import json
import math
import re
from collections import Counter
from pathlib import Path

MODEL = Path(__file__).resolve().parent / "model.json"
AI_MODEL = MODEL.with_name("ai_model.json")       # text that tries to instruct an AI assistant

_URL = re.compile(r"(?:https?\s?:\s?/\s?/|www\s?\.\s?)\S{0,300}")
_MAIL = re.compile(r"[\w.+-]{1,64}\s?@\s?[\w-]{1,63}(?:\s?\.\s?[\w-]{1,63}){1,4}")
MARKERS = {"zzurl": "a web link", "zzmail": "an email address", "zzmoney": "a money sign", "zzbang": "exclamation marks"}


def tokens(text: str) -> list[str]:
    """Lower-case words of 2+ letters, plus markers for links, addresses, money signs and '!'.
    The words come from many different corpora, so names, numbers and punctuation are dropped."""
    t = _URL.sub(" zzurl ", re.sub(r"\s+", " ", text.lower())[:200_000])
    t = _MAIL.sub(" zzmail ", t)
    t = re.sub(r"[$€£₹]", " zzmoney ", t).replace("!", " zzbang ").replace("'", "").replace("\u2019", "")
    return re.findall(r"[a-z]{2,20}", t)


def terms(text: str, bigrams: bool) -> list[str]:
    w = tokens(text)
    return w + [f"{a} {b}" for a, b in zip(w, w[1:])] if bigrams else w


@functools.lru_cache(maxsize=4)
def load(path: Path) -> dict | None:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def _pretty(term: str) -> str:
    a, _, b = term.partition(" ")
    return f"repeated {MARKERS[a]}" if a == b and a in MARKERS else " ".join(MARKERS.get(w, w) for w in term.split())


def predict(text: str, top: int = 8, model: Path | None = None) -> dict:
    """Return the scam score, a cautious label and the words that mattered most."""
    m = load(model or MODEL)
    if m is None:
        return {"available": False}
    counts = Counter(t for t in terms(text, m["bigrams"]) if t in m["weights"])
    known = sum(1 for t in counts if " " not in t)
    vec = {t: (1 + math.log(c)) * m["weights"][t][0] for t, c in counts.items()}
    norm = math.sqrt(sum(v * v for v in vec.values())) or 1.0
    parts = {t: v / norm * m["weights"][t][1] for t, v in vec.items()}
    raw = sum(parts.values()) + m["intercept"]
    z = m["platt"][0] * raw + m["platt"][1]
    score = 1 / (1 + math.exp(-max(-30.0, min(30.0, z))))
    if known < 8:
        label = "too_short"
    elif score >= m["threshold_high"]:
        label = "scam_like"
    elif score >= m["threshold_low"]:
        label = "unsure"
    else:
        label = "no_strong_signs"
    ranked = sorted(parts.items(), key=lambda kv: kv[1], reverse=True)
    return {"available": True, "score": round(score, 3), "label": label, "known_words": known,
            "warning_words": [{"word": _pretty(t), "weight": round(v, 3)} for t, v in ranked[:top] if v > 0.02],
            "calming_words": [{"word": _pretty(t), "weight": round(v, 3)} for t, v in ranked[::-1][:4] if v < -0.02]}
