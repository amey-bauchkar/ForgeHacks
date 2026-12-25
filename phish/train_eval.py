"""Train the scam model on old spam, money scams and phishing, and test it on newer phishing and another collection.

    python -m phish.train_eval --data raw_data

raw_data must contain Enron.csv, Ling.csv, SpamAssasin.csv, Nazario.csv and CEAS_08.csv from
kaggle.com/datasets/naserabdullahalam/phishing-email-dataset (CC BY-SA 4.0). Not committed.

Honesty rules built into this file:
- Test collections are never used to choose anything: settings, calibration and thresholds come
  from the training collections only, by leaving one whole collection out at a time.
- Emails that appear in both training and test data are removed from training.
- A word is used only if it occurs in at least two training collections, so the model cannot
  simply memorise one company's names. Words that come from how a collection was made (COLLECTOR) are never used.
- Phishing is split by time: 2015 to 2018 to learn, 2019 to choose one setting, 2020 to 2022 only for the final test.
  All of it was collected by one person, so real results on other phishing can be lower.

Version 1 (22 December) never saw phishing in training and caught 46.9% of Nazario. We knew that number, but not the
result for each year, before we made this version. metrics.json also holds version 1 on exactly the same test emails.
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split

from bench.email_bench import wilson
from phish import predict as P

TRAIN, TUNE = ["Enron", "Ling", "SpamAssasin", "Nigerian_Fraud", "Nazario_2015_2018"], "Nazario_2019"
TEST = ["Nazario_2020_2022", "CEAS_08"]
COLLECTOR = {"jose", "monkey", "nazario", "spamassassin", "sightings", "enron", "utf", "iso", "ceas"}
HERE = Path(__file__).resolve().parent
SEED = 7


def load(folder: Path) -> pd.DataFrame:
    frames = []
    for name in ("Enron", "Ling", "SpamAssasin", "Nigerian_Fraud", "Nazario", "CEAS_08"):
        d = pd.read_csv(folder / f"{name}.csv", usecols=lambda c: c in ("subject", "body", "label", "date"))
        source = name
        if name == "Nazario":
            year = pd.to_numeric(d.date.astype(str).str.extract(r"\b(20\d\d)\b")[0])
            source = np.select([year <= 2018, year == 2019, year >= 2020], [TRAIN[-1], TUNE, TEST[0]], "no_date")
        frames.append(pd.DataFrame({"source": source, "y": d.label.astype(int),
                                    "text": d.subject.fillna("") + "\n" + d.body.fillna("").astype(str)}))
    df = pd.concat(frames, ignore_index=True)
    df["fp"] = df.text.map(lambda t: " ".join(P.tokens(t))[:400])
    before = df.source.value_counts().to_dict()
    df = df[df.fp.str.len() > 20].drop_duplicates(["source", "fp"])
    df = df[df.source != "no_date"]
    test_fp = set(df.fp[df.source.isin(TEST)])
    df = df[df.source.isin(TEST) | ~df.fp.isin(test_fp)]
    df = df[(df.source != TUNE) | ~df.fp.isin(set(df.fp[df.source.isin(TRAIN)]))]
    df = df[df.source.isin(TEST) | ~df.duplicated("fp")].reset_index(drop=True)
    df.attrs["before"] = before
    return df


def fit(df: pd.DataFrame, bigrams: bool, C: float, by_source: bool):
    """Vectoriser and classifier trained on df only."""
    vec = TfidfVectorizer(analyzer=lambda t: P.terms(t, bigrams), sublinear_tf=True, min_df=5, max_df=0.6)
    vec.fit(df.text)
    vocab = np.array(vec.get_feature_names_out())
    X = vec.transform(df.text)
    if df.source.nunique() > 1:
        spread = sum((np.asarray((X[(df.source == s).to_numpy()] > 0).sum(0)).ravel() >= 3).astype(int)
                     for s in df.source.unique())
        keep = (spread >= 2) & np.array([not COLLECTOR & set(w.split()) for w in vocab])
        vec = TfidfVectorizer(analyzer=lambda t: P.terms(t, bigrams), sublinear_tf=True, vocabulary=vocab[keep])
        X = vec.fit_transform(df.text)
    group = df.source.astype(str) + df.y.astype(str) if by_source else df.y.astype(str)
    w = group.map(len(df) / (group.nunique() * group.value_counts())).to_numpy()
    return vec, LogisticRegression(C=C, max_iter=2000).fit(X, df.y, sample_weight=w)


def scores(model, texts) -> np.ndarray:
    vec, clf = model
    return clf.decision_function(vec.transform(texts))


def frac(k, n) -> dict:
    lo, hi = wilson(int(k), int(n))
    return {"k": int(k), "n": int(n), "rate": round(k / n, 4), "low": round(lo, 4), "high": round(hi, 4)}


def report(y: np.ndarray, p: np.ndarray, t: float) -> dict:
    y, hit = np.asarray(y), p >= t
    out = {"emails": len(y), "scam_caught": frac((hit & (y == 1)).sum(), (y == 1).sum())}
    if (y == 0).any():
        tp, fp = (hit & (y == 1)).sum(), (hit & (y == 0)).sum()
        prec, rec = tp / max(1, tp + fp), tp / (y == 1).sum()
        out |= {"normal_wrongly_flagged": frac(fp, (y == 0).sum()), "precision": round(float(prec), 4),
                "f1": round(float(2 * prec * rec / max(1e-9, prec + rec)), 4), "auc": round(float(roc_auc_score(y, p)), 4),
                "accuracy": round(float((hit == y).mean()), 4),
                "always_guess_majority": round(float(max(y.mean(), 1 - y.mean())), 4)}
    return out


def evaluate(df: pd.DataFrame, high: float, low: float, path: Path | None = None) -> dict:
    """Test the exact JSON model the app uses, not the sklearn object."""
    unseen = {}
    for s in TEST:
        d = df[df.source == s]
        y, p = d.y.to_numpy(), np.array([P.predict(t, model=path)["score"] for t in d.text])
        unseen[s] = report(y, p, high)
        unseen[s]["scam_at_least_unsure"] = frac(((p >= low) & (y == 1)).sum(), (y == 1).sum())
        if (y == 0).any():
            unseen[s]["normal_at_least_unsure"] = frac(((p >= low) & (y == 0)).sum(), (y == 0).sum())
            bins = np.clip((p * 5).astype(int), 0, 4)
            unseen[s]["calibration"] = [{"score_from": i / 5, "emails": int((bins == i).sum()),
                                         "really_scam": round(float(y[bins == i].mean()), 3)}
                                        for i in range(5) if (bins == i).any()]
    return unseen


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--C", type=float, nargs="*", help="try only these settings (default: 3 and 10)")
    ap.add_argument("--before", type=Path, help="an older model.json, tested on the same emails for comparison")
    ap.add_argument("--eval-only", action="store_true", help="test the saved model again, no training")
    a = ap.parse_args()
    df = load(a.data)
    if a.eval_only:
        m = json.loads((HERE / "metrics.json").read_text(encoding="utf-8"))
        m["unseen"] = evaluate(df, m["settings"]["threshold_high"], m["settings"]["threshold_low"])
        (HERE / "metrics.json").write_text(json.dumps(m, indent=1, ensure_ascii=False), encoding="utf-8")
        print(json.dumps(m["unseen"], indent=1))
        return
    tr = df[df.source.isin(TRAIN)].reset_index(drop=True)
    print(df.groupby(["source", "y"]).size().unstack(fill_value=0))

    # 1. Choose C on the 2019 phishing emails, at the level that 3% of left-out normal mail reaches. Pairs of words and
    #    equal weight for every collection stay as in version 1, where a wider search chose them.
    best, tune = None, df[df.source == TUNE]
    for C in (a.C or (3.0, 10.0)):
        held, aucs = np.zeros(len(tr)), {}
        for s in TRAIN:
            out = (tr.source == s).to_numpy()
            held[out] = scores(fit(tr[~out], True, C, True), tr.text[out])
            if tr.y[out].nunique() == 2:            # the scam-only collections have no AUC
                aucs[s] = round(float(roc_auc_score(tr.y[out], held[out])), 4)
        final = fit(tr, True, C, True)
        level = np.quantile(held[(tr.y == 0).to_numpy()], 0.97)
        caught = float((scores(final, tune.text) >= level).mean())
        print(f"C={C}: 2019 phishing caught {caught:.3f}, AUC per left-out source {aucs}", flush=True)
        if best is None or caught > best[0]:
            best = (caught, C, held, aucs, final)
    caught, C, held, aucs, (vec, clf) = best
    bigrams = by_source = True

    # 2. Turn raw scores into probabilities, and choose thresholds, on left-out-collection scores only.
    platt = LogisticRegression(C=1e6, class_weight="balanced").fit(held.reshape(-1, 1), tr.y)
    pa, pb = float(platt.coef_[0, 0]), float(platt.intercept_[0])
    prob = lambda z: 1 / (1 + np.exp(-(pa * z + pb)))
    ham = np.sort(prob(held[(tr.y == 0).to_numpy()]))
    high = round(float(ham[int(len(ham) * 0.97)]), 3)        # about 3% of left-out normal mail above this
    low = round(float(min(high, ham[int(len(ham) * 0.88)])), 3)

    # 3. Save the final model, then one look at the unseen collections.
    names, idf, coef = vec.get_feature_names_out(), vec.idf_, clf.coef_[0]
    keep = np.argsort(-np.abs(coef * idf))[:20000]
    model = {"about": "TF-IDF + logistic regression. weights: term -> [idf, coefficient]. Licence of this file: CC BY-SA 4.0, "
                      "because it is derived from the dataset.",
             "bigrams": bigrams, "intercept": float(clf.intercept_[0]), "platt": [pa, pb],
             "threshold_high": high, "threshold_low": low,
             "weights": {str(names[i]): [round(float(idf[i]), 4), round(float(coef[i]), 4)] for i in sorted(keep)}}
    P.MODEL.write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    P.load.cache_clear()

    unseen, before = evaluate(df, high, low), None
    if a.before:
        old = json.loads(a.before.read_text(encoding="utf-8"))
        before = evaluate(df, old["threshold_high"], old["threshold_low"], a.before)

    # 4. The flattering number most projects quote: a random split of the same collections.
    a_tr, a_te = train_test_split(tr, test_size=0.2, random_state=SEED, stratify=tr.source + tr.y.astype(str))
    easy = report(a_te.y.to_numpy(), prob(scores(fit(a_tr.reset_index(drop=True), bigrams, C, by_source), a_te.text)), high)

    metrics = {
        "trained_on": TRAIN, "tested_on": TEST, "date": time.strftime("%Y-%m-%d"),
        "emails_used": {s: {"normal": int(((df.source == s) & (df.y == 0)).sum()), "scam_or_spam": int(((df.source == s) & (df.y == 1)).sum()),
                            "before_cleaning": int(df.attrs["before"][s])} for s in TRAIN + TEST},
        "settings": {"bigrams": bigrams, "balance_by_source": by_source, "C": C, "words": len(model["weights"]),
                     "threshold_high": high, "threshold_low": low},
        "left_out_collection_auc": aucs, "tune_2019_caught": round(caught, 4), "unseen": unseen, "version_1_same_emails": before, "random_split_same_collections": easy,
        "top_scam_words": [P._pretty(str(names[i])) for i in np.argsort(-coef)[:25]],
        "top_normal_words": [P._pretty(str(names[i])) for i in np.argsort(coef)[:25]],
        "note": "Labels mark spam as well as phishing. Nazario_2020_2022 holds only phishing, so it can show misses but not false alarms.",
    }
    (HERE / "metrics.json").write_text(json.dumps(metrics, indent=1, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: metrics[k] for k in ("settings", "unseen", "version_1_same_emails", "random_split_same_collections", "top_scam_words", "top_normal_words")}, indent=1))


if __name__ == "__main__":
    main()
