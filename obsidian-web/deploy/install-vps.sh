#!/usr/bin/env bash
set -euo pipefail

echo "=== Установка ObsidianWeb на VPS ==="
if ! command -v docker >/dev/null 2>&1; then
  echo "Устанавливаем Docker..."
  curl -fsSL https://get.docker.com | sh
fi

if [ ! -f .env ]; then
  SECRET=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  read -r -s -p "Задайте пароль для входа в ObsidianWeb (Enter — без пароля): " PWD_INPUT
  echo ""
  ESCAPED_PWD=${PWD_INPUT//\'/\'\\\'\'}
  cat > .env <<EOF
PORT=3456
HOST=0.0.0.0
VAULTS_DIR=./vaults
AUTH_SECRET=${SECRET}
APP_PASSWORD='${ESCAPED_PWD}'
EOF
  chmod 600 .env
fi

mkdir -p vaults
docker compose up -d --build
echo "Готово! Приложение работает 24/7 на порту 3456."
