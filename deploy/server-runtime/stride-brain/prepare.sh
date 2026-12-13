#!/usr/bin/env bash
# Выполняется от root перед каждым проходом: возвращает агенту права только на его зону вики.
set -euo pipefail
cd "/opt/obsidian/vaults/мозг-наставника"
chown -hR stride-brain:stride-brain 10_Staging 20_Wiki 40_Bases .git index.md log.md
chown root:root . 00_Raw 30_Private AGENTS.md ai-docs
chmod 700 30_Private
