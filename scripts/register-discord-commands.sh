#!/usr/bin/env bash
# Register slash commands for Keepclip (bot1) and Keepclip Stacker (bot2).
# Usage:
#   export DISCORD_BOT_API_SECRET='your-secret-or-bot1-token'
#   ./scripts/register-discord-commands.sh          # both
#   ./scripts/register-discord-commands.sh 1        # Keepclip only
#   ./scripts/register-discord-commands.sh 2        # Stacker only

set -euo pipefail
BASE="${KEEPCLIP_API:-https://keepclip.vercel.app}"
BOT="${1:-both}"
SECRET="${DISCORD_BOT_API_SECRET:-${DISCORD_BOT_TOKEN:-}}"

if [[ -z "$SECRET" ]]; then
  echo "Set DISCORD_BOT_API_SECRET or DISCORD_BOT_TOKEN" >&2
  exit 1
fi

echo "Registering bot=$BOT ..."
curl -sS -X POST "$BASE/api/discord?action=register&bot=$BOT" \
  -H "Authorization: Bearer $SECRET" \
  -H "Content-Type: application/json" | python3 -m json.tool || true
