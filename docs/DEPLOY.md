# Publish the code and, if you want, the app

Nothing here has been done yet. Your team does these steps.

## 1. Push to GitHub (needed)

Create an empty public repo on GitHub, without a README. Then, inside this folder:

```
git remote add origin https://github.com/YOUR-NAME/inbox-xray-canary-lab.git
git push -u origin main
```

## 2. Put the app online (optional, recommended by the rules)

The app needs no key, no database and no paid service. Any host that runs Python works. Use these settings:

| Setting | Value |
|---|---|
| Python version | 3.10 or newer |
| Build command | `pip install -r requirements.txt` |
| Start command | `uvicorn app.server:app --host 0.0.0.0 --port $PORT` |

**Do not set `GROQ_API_KEY` on the host.** The public app never calls a model.

Check the host's current free plan before you sign up, and do not enter a card for this.
After it is online: open every tab, press Play once, paste a test email, and try "Check a message or QR code".
