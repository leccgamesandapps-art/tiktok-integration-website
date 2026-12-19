# Register Discord slash commands

## Keepclip (bot 1)

```bash
curl -X POST "https://keepclip.vercel.app/api/discord?action=register&bot=1" \
  -H "Authorization: Bearer YOUR_DISCORD_BOT_API_SECRET_OR_BOT_TOKEN"
```

Commands: `/keepclip connect|verify|disconnect|share|yt_share|help`

## Keepclip Stacker (bot 2)

```bash
curl -X POST "https://keepclip.vercel.app/api/discord?action=register&bot=2" \
  -H "Authorization: Bearer YOUR_DISCORD_BOT_API_SECRET_OR_BOT_TOKEN"
```

Commands:
- **`/fanselect type:xscc`** — claim XSCC role (same role id as old `/xscc`)
- `/fanstacker` — list fan commands
- `/help`

> Why not `/xscc`? Some Discord clients remap short names (e.g. toward `/tts`). Use **`/fanselect`**.

## Both bots

```bash
curl -X POST "https://keepclip.vercel.app/api/discord?action=register&bot=both" \
  -H "Authorization: Bearer YOUR_DISCORD_BOT_API_SECRET_OR_BOT_TOKEN"
```

Requires `DISCORD_BOT_TOKEN` and `DISCORD_BOT_TOKEN_BOT2` on Vercel.

Or: `./scripts/register-discord-commands.sh both`
