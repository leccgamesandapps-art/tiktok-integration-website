# Keepclip Python Worker (optional, free-tier friendly)

## Important: Vercel cannot run this

Vercel Functions are **request → response only**. They stop when the request ends.

That means on Vercel you **cannot** have:

- A Python process running 24/7 in the background
- A classic Discord gateway bot (`discord.py` / `on_ready` loop)
- Celery / RQ / long background jobs

Keepclip on Vercel already runs:

| Piece | How it runs on Vercel |
|-------|------------------------|
| Website (`dashboard#link`, `#saved`) | Static + React |
| Discord slash commands | HTTP `POST /api/interactions` (no always-on bot process) |
| TikTok / Instagram / Threads resolve | Serverless Node `api/*` |
| YourCode + cloud saves | Blob storage |

## What this folder is for

Deploy **this** Python app on a free always-on host if you want stronger free Instagram/Threads link fetching:

- [Railway](https://railway.app) free trial / hobby
- [Render](https://render.com) free web service
- [Fly.io](https://fly.io)
- Any small VPS

Then set on Vercel:

```
PYTHON_FETCH_URL=https://your-python-service.example.com/resolve
```

Keepclip’s `/api/social/resolve` will call Python first (when set), then fall back to Node scrape.

## Run locally

```bash
cd python_worker
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8080
```

Test:

```bash
curl "http://127.0.0.1:8080/resolve?url=https://www.instagram.com/p/SHORTCODE/"
```

## Discord

Slash commands stay on Vercel (`/api/interactions`).  
Do **not** put a second Discord gateway bot here unless you remove the Interactions Endpoint — two bots fighting the same application will break replies.

Re-invite with commands scope:

https://discord.com/api/oauth2/authorize?client_id=1580239810570748028&permissions=2048&scope=bot%20applications.commands

Then type `/keepclip` in your server chat.
