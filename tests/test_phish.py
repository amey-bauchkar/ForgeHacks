"""Offline tests for the scam check."""
import json

import pytest

from phish import predict as P

METRICS = P.MODEL.parent / "metrics.json"
needs_model = pytest.mark.skipif(not P.MODEL.exists(), reason="model not trained")


def test_tokens_hide_addresses_links_and_numbers():
    t = P.tokens("Hi Sam! Pay $50 at https://bad.example/x?y=1 or mail joe@bad.example, don't wait")
    assert {"zzurl", "zzmail", "zzmoney", "zzbang", "dont"} <= set(t)
    assert "bad" not in t and "joe" not in t and "50" not in t


def test_spaced_out_corpus_style_is_read_the_same_way():
    assert P.tokens("see http : / / a . b now") [:2] == ["see", "zzurl"]


def test_missing_model_is_reported(monkeypatch, tmp_path):
    P.load.cache_clear()
    monkeypatch.setattr(P, "MODEL", tmp_path / "none.json")
    assert P.predict("hello") == {"available": False}
    P.load.cache_clear()


@needs_model
def test_scam_and_normal_examples_and_warning_words():
    scam = P.predict("Dear customer, your account will be suspended. Click here to verify your bank account and password "
                     "immediately or you will lose your money!")
    normal = P.predict("Hello, I read your draft. The method section is clear. We can meet on Tuesday at 3 pm in my office. "
                       "Regards, Prof. Rao")
    assert scam["score"] > 0.8 > 0.3 > normal["score"]
    assert "account" in " ".join(w["word"] for w in scam["warning_words"])
    assert P.predict("ok thanks")["label"] == "too_short"


def test_ai_wording_model_keeps_test_teams_apart_and_reports_false_alarms():
    m = json.loads(P.AI_MODEL.with_name("ai_metrics.json").read_text(encoding="utf-8"))
    assert not set(m["emails"]["learn"]) & set(m["emails"]["test"]) - {"attack"}      # attacks are split by team
    assert m["attacker_teams"]["test"] > 0 and m["flagged"]["normal_mail_ceas"]["both"]["n"] > 1000
    assert "CC BY-SA" in json.loads(P.AI_MODEL.read_text(encoding="utf-8"))["about"]


@needs_model
def test_model_file_is_plain_data_and_small():
    m = json.loads(P.MODEL.read_text(encoding="utf-8"))
    assert "CC BY-SA" in m["about"] and P.MODEL.stat().st_size < 3_000_000
    assert not list(P.MODEL.parent.glob("*.pkl")) and not list(P.MODEL.parent.glob("*.joblib"))


@needs_model
def test_metrics_keep_unseen_and_easy_results_apart():
    m = json.loads(METRICS.read_text(encoding="utf-8"))
    assert not set(m["trained_on"]) & set(m["tested_on"])
    assert "normal_wrongly_flagged" not in m["unseen"]["Nazario_2020_2022"]      # it holds no normal mail
    for s in m["unseen"].values():
        assert s["scam_caught"]["k"] <= s["scam_at_least_unsure"]["k"] <= s["scam_caught"]["n"]
