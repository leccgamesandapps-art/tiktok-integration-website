# MANUS-APPROVE review — DECLINE full transfer

**Date:** 2026-12-20  
**Decision:** **DECLINE** transferring MANUS-APPROVE wholesale into `tiktok-integration-website`.

## What MANUS-APPROVE is

Repo `leccgamesandapps-art/MANUS-APPROVE` is largely a **snapshot/copy** of Keepclip (`tiktok-integration-website`), plus small follow-up commits:

- Discord registration authorization diagnostics
- Channel ID tweak for Stacker permissions

It is **not** a clean independent feature branch with a focused, reviewable diff set.

## Why decline full transfer

1. **Risk of overwrite** — Bulk merge would risk clobbering production fixes already on main (Bot2 path verification, env security, version identity, dual endpoints).
2. **Duplicate codebase** — Almost the entire tree matches Keepclip; transferring “the repo” is not a surgical upgrade.
3. **Unclear Manus-only value** — Useful bits (clearer register 401/503 messages) can be re-applied selectively; they do not require importing the whole tree.
4. **Production already ahead** on dual-bot interactions (`/api/keepclip-bot1`, `/api/keepclip-bot2`), key normalization, and `/fanselect`.

## What Manus should fix next time (feedback)

1. Open a **PR against Keepclip main** with **only** the intended files changed (not a full repo copy).
2. Document each change: file, why, how tested.
3. Do **not** rewrite Discord interaction URLs or public keys without a verification checklist for **both** apps.
4. Stacker fan roles: register **`/fanselect`** with a `type` choice — do **not** rely on bare `/xscc` (Discord clients can remap it toward `/tts`).
5. Never commit secrets or `.env` values.
6. After command changes, provide working `curl` register for **both** bot tokens.

## Approved direction (done on Keepclip main instead)

- `/fanselect type:xscc` (same role id as before)
- Dual register: `?action=register&bot=both|1|2`
- Keep Bot1 interaction endpoint and verification intact

**Status:** MANUS-APPROVE remains a reference sandbox. Production source of truth is **tiktok-integration-website**.
