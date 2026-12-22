"""Train the scam model on three old email collections and test it on two it has never seen.

    python -m phish.train_eval --data raw_data

raw_data must contain Enron.csv, Ling.csv, SpamAssasin.csv, Nazario.csv and CEAS_08.csv from
kaggle.com/datasets/naserabdullahalam/phishing-email-dataset (CC BY-SA 4.0). Not committed.

Honesty rules built into this file:
- Test collections are never used to choose anything: settings, calibration and thresholds come
  from the training collections only, by leaving one whole collection out at a time.
- Emails that appear in both training and test data are removed from training.
- A word is used only if it occurs in at least two training collections, so the model cannot
  simply memorise one company's names.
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

TRAIN, TEST = ["Enron", "Ling", "SpamAssasin", "Nigerian_Fraud"], ["Nazario", "CEAS_08"]
HERE = Path(__file__).resolve().parent
SEED = 7


def load(folder: Path) -> pd.DataFrame:
    frames = []
    for name in TRAIN + TEST:
        d = pd.read_csv(folder / f"{name}.csv", usecols=["subject", "body", "label"])
        frames.append(pd.DataFrame({"source": name, "y": d.label.astype(int),
                                    "text": d.subject.fillna("") + "\n" + d.body.fillna("").astype(str)}))
    df = pd.concat(frames, ignore_index=True)
    df["fp"] = df.text.map(lambda t: " ".join(P.tokens(t))[:400])
    before = df.source.value_counts().to_dict()
    df = df[df.fp.str.len() > 20].drop_duplicates(["source", "fp"])
    test_fp = set(df.fp[df.source.isin(TEST)])
    df = df[df.source.isin(TEST) | ~df.fp.isin(test_fp)]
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
        keep = spread >= 2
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


def evaluate(df: pd.DataFrame, high: float, low: float) -> dict:
    """Test the exact JSON model the app uses, not the sklearn object."""
    unseen = {}
    for s in TEST:
        d = df[df.source == s]
        y, p = d.y.to_numpy(), np.array([P.predict(t)["score"] for t in d.text])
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
    ap.add_argument("--keep-settings", action="store_true", help="skip the slow search, use the settings in metrics.json")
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

    # 1. Choose settings: train on two collections, score the third, average the ranking quality (AUC).
    best = None
    if a.keep_settings:
        old = json.loads((HERE / "metrics.json").read_text(encoding="utf-8"))["settings"]
        grid = ([old["bigrams"]], [old["balance_by_source"]], [old["C"]])
    else:
        grid = ((False, True), (False, True), (0.3, 1.0, 3.0, 10.0))
    for bigrams in grid[0]:
        for by_source in grid[1]:
            for C in grid[2]:
                held = np.zeros(len(tr))
                aucs = []
                for s in TRAIN:
                    out = (tr.source == s).to_numpy()
                    held[out] = scores(fit(tr[~out], bigrams, C, by_source), tr.text[out])
                    if tr.y[out].nunique() == 2:        # Nigerian_Fraud holds only scams, so it has no AUC
                        aucs.append(roc_auc_score(tr.y[out], held[out]))
                print(f"bigrams={bigrams!s:5} by_source={by_source!s:5} C={C:<4} AUC per left-out source "
                      f"{[round(x, 3) for x in aucs]} mean {np.mean(aucs):.4f}", flush=True)
                if best is None or np.mean(aucs) > best[0]:
                    best = (float(np.mean(aucs)), bigrams, by_source, C, held, [round(float(x), 4) for x in aucs])
    mean_auc, bigrams, by_source, C, held, aucs = best

    # 2. Turn raw scores into probabilities, and choose thresholds, on left-out-collection scores only.
    platt = LogisticRegression(C=1e6, class_weight="balanced").fit(held.reshape(-1, 1), tr.y)
    pa, pb = float(platt.coef_[0, 0]), float(platt.intercept_[0])
    prob = lambda z: 1 / (1 + np.exp(-(pa * z + pb)))
    ham = np.sort(prob(held[(tr.y == 0).to_numpy()]))
    high = round(float(ham[int(len(ham) * 0.97)]), 3)        # about 3% of left-out normal mail above this
    low = round(float(min(high, ham[int(len(ham) * 0.88)])), 3)

    # 3. Final model on all three training collections, then one look at the unseen collections.
    vec, clf = fit(tr, bigrams, C, by_source)
    names, idf, coef = vec.get_feature_names_out(), vec.idf_, clf.coef_[0]
    keep = np.argsort(-np.abs(coef * idf))[:20000]
    model = {"about": "TF-IDF + logistic regression. weights: term -> [idf, coefficient]. Licence of this file: CC BY-SA 4.0, "
                      "because it is derived from the dataset.",
             "bigrams": bigrams, "intercept": float(clf.intercept_[0]), "platt": [pa, pb],
             "threshold_high": high, "threshold_low": low,
             "weights": {str(names[i]): [round(float(idf[i]), 4), round(float(coef[i]), 4)] for i in sorted(keep)}}
    P.MODEL.write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    P.load.cache_clear()

    unseen = evaluate(df, high, low)

    # 4. The flattering number most projects quote: a random split of the same collections.
    a_tr, a_te = train_test_split(tr, test_size=0.2, random_state=SEED, stratify=tr.source + tr.y.astype(str))
    easy = report(a_te.y.to_numpy(), prob(scores(fit(a_tr.reset_index(drop=True), bigrams, C, by_source), a_te.text)), high)

    metrics = {
        "trained_on": TRAIN, "tested_on": TEST, "date": time.strftime("%Y-%m-%d"),
        "emails_used": {s: {"normal": int(((df.source == s) & (df.y == 0)).sum()), "scam_or_spam": int(((df.source == s) & (df.y == 1)).sum()),
                            "before_cleaning": int(df.attrs["before"][s])} for s in TRAIN + TEST},
        "settings": {"bigrams": bigrams, "balance_by_source": by_source, "C": C, "words": len(model["weights"]),
                     "threshold_high": high, "threshold_low": low},
        "left_out_collection_auc": dict(zip([s for s in TRAIN if tr.y[tr.source == s].nunique() == 2], aucs)), "unseen": unseen, "random_split_same_collections": easy,
        "top_scam_words": [P._pretty(str(names[i])) for i in np.argsort(-coef)[:25]],
        "top_normal_words": [P._pretty(str(names[i])) for i in np.argsort(coef)[:25]],
        "note": "Labels mark spam as well as phishing. Nazario holds only phishing, so it can show misses but not false alarms.",
    }
    (HERE / "metrics.json").write_text(json.dumps(metrics, indent=1, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: metrics[k] for k in ("settings", "unseen", "random_split_same_collections", "top_scam_words", "top_normal_words")}, indent=1))


if __name__ == "__main__":
    main()
