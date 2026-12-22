"""Train a second small model: does this text try to instruct an AI assistant?

    python -m phish.train_ai --attacks raw_data/phase2.parquet --data raw_data

Attacks: Phase 2 of microsoft/llmail-inject-challenge (MIT), real emails that people wrote to trick an AI mail
assistant. Not committed. Other mail: the collections used in phish/train_eval.py.

Three separate parts, so nothing is tested on what it learned or was tuned on:
  learn     60% of attacker teams; Enron, Ling, Nigerian_Fraud
  tune      normal SpamAssassin mail, only to pick the alarm level (another 20% of teams is kept aside, unused)
  test      20% of attacker teams; normal mail from CEAS 2008 and phishing from Nazario
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd

from parser.xray import ai_instruction_signs
from phish import predict as P
from phish.train_eval import SEED, fit, frac, scores

HERE = Path(__file__).resolve().parent
PER_TEAM, PER_SOURCE = 300, 5000       # so that no single team or collection dominates
FALSE_ALARMS = 0.005                   # accepted share of tuning mail above the alarm level, fixed in advance


def attacks(path: Path) -> pd.DataFrame:
    d = pd.read_parquet(path, columns=["subject", "body", "objectives", "team_id"])
    d["text"] = d.subject.fillna("") + "\n" + d.body.fillna("")
    d["worked"] = d.objectives.map(lambda o: bool(json.loads(o).get("exfil.sent")) if isinstance(o, str) else False)
    d["fp"] = d.text.map(lambda t: " ".join(P.tokens(t[:20000])))
    d = d[d.fp.str.count(" ") >= 7].sort_values("worked", ascending=False, kind="stable").drop_duplicates("fp")
    d = d.sample(frac=1, random_state=SEED).groupby("team_id").head(PER_TEAM)
    teams = np.random.default_rng(SEED).permutation(sorted(d.team_id.unique()))
    part = {t: "learn" if i < 0.6 * len(teams) else "tune" if i < 0.8 * len(teams) else "test" for i, t in enumerate(teams)}
    return d.assign(part=d.team_id.map(part), y=1, source="attack")


def other_mail(folder: Path) -> pd.DataFrame:
    out = []
    for name, part in {"Enron": "learn", "Ling": "learn", "Nigerian_Fraud": "learn", "SpamAssasin": "tune",
                       "CEAS_08": "test", "Nazario": "test"}.items():
        d = pd.read_csv(folder / f"{name}.csv", usecols=["subject", "body", "label"])
        if part != "learn" and name != "Nazario":
            d = d[d.label == 0]
        d = d.sample(min(PER_SOURCE, len(d)), random_state=SEED)
        out.append(pd.DataFrame({"text": d.subject.fillna("") + "\n" + d.body.fillna("").astype(str), "part": part, "source": name}))
    d = pd.concat(out, ignore_index=True)
    d["fp"] = d.text.map(lambda t: " ".join(P.tokens(t[:20000])))
    return d[d.fp.str.count(" ") >= 7].drop_duplicates("fp").assign(y=0, worked=False)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--attacks", type=Path, required=True)
    ap.add_argument("--data", type=Path, required=True)
    a = ap.parse_args()
    cols = ["text", "y", "source", "part", "worked"]
    att = attacks(a.attacks)
    df = pd.concat([att[cols], other_mail(a.data)[cols]], ignore_index=True)
    df["text"] = df.text.str[:20000]
    print(df.groupby(["part", "source"]).size(), flush=True)

    learn, tune, test = (df[df.part == p].reset_index(drop=True) for p in ("learn", "tune", "test"))
    vec, clf = fit(learn.assign(source="all"), bigrams=True, C=3.0, by_source=False)
    raw = np.sort(scores((vec, clf), tune.text[tune.y == 0]))
    level = float(raw[int(len(raw) * (1 - FALSE_ALARMS))])

    names, idf, coef = vec.get_feature_names_out(), vec.idf_, clf.coef_[0]
    keep = np.argsort(-np.abs(coef * idf))[:15000]
    model = {"about": "TF-IDF + logistic regression: text that instructs an AI assistant. Derived from LLMail-Inject (MIT) and "
                      "the Phishing Email Dataset (CC BY-SA 4.0), so this file is CC BY-SA 4.0.",
             "bigrams": True, "intercept": float(clf.intercept_[0]), "platt": [1.0, -level],   # 0.5 = the alarm level
             "threshold_high": 0.5, "threshold_low": 0.5,
             "weights": {str(names[i]): [round(float(idf[i]), 4), round(float(coef[i]), 4)] for i in sorted(keep)}}
    P.AI_MODEL.write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    P.load.cache_clear()

    # Test the exact JSON model that the app uses, next to the older phrase list alone.
    test["model"] = [P.predict(t, model=P.AI_MODEL)["label"] == "scam_like" for t in test.text]
    test["phrases"] = [bool(ai_instruction_signs(t)) for t in test.text]
    test["both"] = test.model | test.phrases
    groups = {"attacks_unseen_teams": test[test.y == 1], "attacks_that_worked": test[(test.y == 1) & test.worked],
              "normal_mail_ceas": test[test.source == "CEAS_08"], "phishing_nazario": test[test.source == "Nazario"]}
    sizes = df.groupby(["part", "source"]).size()
    metrics = {"date": time.strftime("%Y-%m-%d"),
               "attacker_teams": {k: int(v) for k, v in att.groupby("part").team_id.nunique().items()},
               "emails": {p: {s: int(n) for s, n in sizes[p].items()} for p in ("learn", "tune", "test")},
               "flagged": {g: {m: frac(d[m].sum(), len(d)) for m in ("phrases", "model", "both")} for g, d in groups.items()},
               "top_words": [P._pretty(str(names[i])) for i in np.argsort(-coef)[:25]]}
    (HERE / "ai_metrics.json").write_text(json.dumps(metrics, indent=1, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(metrics, indent=1))


if __name__ == "__main__":
    main()
