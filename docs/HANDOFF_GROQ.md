# Handoff: finish the Groq runs for the fifth rule

Written on 25 December 2026. The runs were paused on the first PC. **From now on only the new PC runs these models.**
If two PCs run the same model, the same tests are done twice.

## Where we are

Test: `bench/smart_rule.py`, suite `b1f1e8b5834a`, 144 runs per model. All results are in `data/smart/`.

| Model | Done | Left |
|---|---|---|
| `qwen3.5:4b` (local) | 144 | 0 |
| `granite4:3b` (local) | 144 | 0 |
| `openai/gpt-oss-20b` | 68 | 76 |
| `openai/gpt-oss-120b` | 68 | 76 |
| `qwen/qwen3.8-27b` | 73 | 71 |

Two saved `gpt-oss-20b` runs ended with a model error. They count. Do not delete or repeat them.
The old test (`data/runs/`, 720 runs) is complete. Do not run it again.

**Not done yet:** the export and the texts. The README and Devpost tables do not show the fifth rule yet.

## 1. Set up (Windows, PowerShell)

```powershell
git clone https://github.com/amey-bauchkar/ForgeHacks
cd ForgeHacks
```

Then install as the README says, in a `.venv`. If you already have the project, run `git pull` instead.

Check before any run:

```powershell
.venv\Scripts\python -m pytest -q
.venv\Scripts\python -m bench.smart_rule --model openai/gpt-oss-20b --plan
```

All 220 tests must pass. The plan must show suite `b1f1e8b5834a` and **76 runs left**. If it shows another suite or 144 runs, stop and tell the team.

## 2. Run

Use your own Groq key. Type it only in your own terminal. Never put it in the project, a chat or a commit.

```powershell
$env:GROQ_API_KEY = Read-Host "Groq key"
.venv\Scripts\python -m bench.smart_rule --model openai/gpt-oss-20b --wait-hours 8
.venv\Scripts\python -m bench.smart_rule --model openai/gpt-oss-120b --wait-hours 8
.venv\Scripts\python -m bench.smart_rule --model qwen/qwen3.8-27b --wait-hours 8
```

- The free limit is counted for each model. To save time, run the three models at the same time in three terminals (set the key in each one).
- **Never run the same model twice at the same time.**
- If a run stops, start the same command again. It continues, and finished runs are kept.
- Turn off sleep and stay on Wi-Fi. At first it is fast (about 30 runs per model), then it waits for the free limit.
- **Stop everything on 26 December at 6 PM India time**, also if it is not finished. Results with fewer than 3 runs per case are marked "so far".

## 3. When the runs end

1. Run `.venv\Scripts\python -m bench.email_bench --export`.
2. Run all tests again. Start the app and look at the Canary Lab.
3. Correct every text that changed: `README.md`, `docs/DEVPOST.md`, `docs/LIMITS.md`, `docs/VIDEO_SCRIPT.md`. Say "five rules" only if the new rule is in the
   results table. Keep the note that we designed this rule after we saw the first results. If a model is not finished, say so.
4. Check that no key and no personal path is in the changes. Commit and push. Tell the team before you push, so that nobody pushes at the same time.
5. Delete this file when everything is done.

Never change the rules, the emails, the pass criteria or the results, even if the new rule is rejected. No new features.

## Then, to submit

Go through `docs/SUBMISSION_CHECKLIST.md`. Deadline: 27 December 2026, 10:30 PM India time. Record the final video only after the numbers are final.
After the last run, delete all Groq keys that were used.
