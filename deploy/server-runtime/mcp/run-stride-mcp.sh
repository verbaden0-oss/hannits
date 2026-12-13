#!/usr/bin/env bash
# Запуск stride-mcp: передаёт только нужные ему переменные, без токена бота и SESSION_SECRET.
set -euo pipefail
source /srv/stride/mcp/env-value.sh
unset DEEPSEEK_API_KEY
for key in COACH_NOTES_OWNER_ID STRIDE_OWNER_ID OBSIDIAN_URL POCKETBASE_URL BRIDGE_EMAIL BRIDGE_PASSWORD PERSONA_TOKEN; do
  value=$(env_value /srv/stride/telegram/telegram.env "$key")
  if [ -n "$value" ]; then export "$key=$value"; fi
done
export VAULTS_DIR="/opt/obsidian/vaults"
export MCP_INDEX_PATH="/srv/stride/mcp/vault-index.sqlite"
exec /root/.bun/bin/bun /srv/stride/mcp/stride-mcp.js
