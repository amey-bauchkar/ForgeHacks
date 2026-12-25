"""How often does the short answer warn on real mail? Needs Node.js and the same raw_data folder as train_eval.py.

    python -m phish.card_check --data raw_data

It runs the code of the browser (app/static/read.js) on the subject and text of each email. The collections hold no hidden
parts, no headers and no real links, so this measures only the words. We looked at half of the Nazario emails (every
second one) and at 2,500 normal CEAS emails while we wrote the rules. So Nazario is
reported on the other half only, and only on 2020 to 2022, because the scam model learned from the older ones.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
from collections import Counter
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
JS = """
import { judge, score } from %s;
import fs from "fs";
const m = JSON.parse(fs.readFileSync(%s, "utf8")), texts = JSON.parse(fs.readFileSync(0, "utf8"));
console.log(JSON.stringify(texts.map((text) => judge({ text, scam: score(text, m) }).level)));
""" % (json.dumps((ROOT / "app/static/read.js").as_uri()), json.dumps(str(ROOT / "phish/model.json")))


def levels(texts: list[str]) -> Counter:
    out: Counter = Counter()
    for i in range(0, len(texts), 4000):
        r = subprocess.run(["node", "--input-type=module", "-e", JS], input=json.dumps(texts[i:i + 4000]), capture_output=True, text=True, encoding="utf-8", check=True)
        out.update(json.loads(r.stdout))
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    folder = ap.parse_args().data

    def load(name):
        d = pd.read_csv(folder / f"{name}.csv", usecols=lambda c: c in ("subject", "body", "label", "date")).fillna("")
        return d, (d.subject.astype(str) + "\n" + d.body.astype(str)).tolist()
    nazario, ceas = load("Nazario"), load("CEAS_08")
    sets = {"phishing_nazario_unseen_half": [t for t, d in list(zip(nazario[1], nazario[0].date.astype(str)))[1::2] if re.search(r"\b202\d\b", d)],
            "normal_ceas": [t for t, y in zip(ceas[1], ceas[0].label) if y == 0],
            "spam_ceas": [t for t, y in zip(ceas[1], ceas[0].label) if y == 1]}
    report = {}
    for name, texts in sets.items():
        c = levels(texts)
        report[name] = {"emails": len(texts), "warned": round((c["danger"] + c["warning"]) / len(texts), 4),
                        "stop": round(c["danger"] / len(texts), 4), "not_enough_to_judge": round(c["unsure"] / len(texts), 4), "levels": dict(sorted(c.items()))}
        print(name, report[name])
    (ROOT / "phish/card_metrics.json").write_text(json.dumps(report, indent=1) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
