# Keepclip dual bots & dual clouds

## Server 1 — Keepclip cloud
- UI: `/dashboard`
- Platforms: TikTok, Instagram, Threads
- Share links: `https://keepclip.vercel.app/share/kc/<sharecode>`
- YourCode (permanent per account item)
- Discord: `/keepclip share yourcode:<code> [username]`
- Bot endpoint: `https://keepclip.vercel.app/api/keepclip-bot1`

## Server 2 — Keepclip secret cloud
- UI: `/yt-dashboard`
- Platforms: YouTube + friends messaging (scaffold)
- Share links: `https://keepclip.vercel.app/share/kc-yt/<sharecode>`
- Your2Code (different namespace from YourCode)
- Discord: `/keepclip yt_share your2code:<code> [username]`

## Bots (guild `1579496280995012728` only)
| Bot | Endpoint | Purpose |
|-----|----------|---------|
| Keepclip | `/api/keepclip-bot1` | connect / share / yt_share |
| Keepclip(Stacker) | `/api/keepclip-bot2` | fan roles / help |

### Discord Developer Portal setup
1. **Keepclip app** → Interactions Endpoint URL = `https://keepclip.vercel.app/api/keepclip-bot1`
2. **Keepclip(Stacker) app** → Interactions Endpoint URL = `https://keepclip.vercel.app/api/keepclip-bot2`
3. Paste each app **Public Key** into Vercel env:
   - `DISCORD_PUBLIC_KEY` (bot1)
   - `DISCORD_PUBLIC_KEY_BOT2` (bot2)
4. Bot tokens in `DISCORD_BOT_TOKEN` and `DISCORD_BOT_TOKEN_BOT2` (never commit)
5. Re-register commands: `POST /api/discord?action=register` with your register bearer

**Rotate any token that was pasted in chat.**
