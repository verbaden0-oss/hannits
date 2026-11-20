#!/usr/bin/env bash
# Сервер синхронизации Stride: PocketBase как отдельный сервис только на 127.0.0.1:8090.
# Наружу его отдаёт nginx Stride (/api/… — белый список путей, см. setup-server.sh).
# Идемпотентно: повторный запуск обновляет бинарник до VERSION и перезапускает сервис.
# Запуск на сервере от root: bash setup-pocketbase.sh
# Ничего вне /srv/stride/pocketbase, пользователя stride-pb и юнита stride-pocketbase не трогает.
set -euo pipefail

VERSION="${PB_VERSION:-0.40.6}"
DIR="/srv/stride/pocketbase"
USER_NAME="stride-pb"
UNIT="/etc/systemd/system/stride-pocketbase.service"
ADMIN_FILE="/root/stride-pocketbase-admin.txt"

mkdir -p "$DIR/pb_data"
id -u "$USER_NAME" >/dev/null 2>&1 || useradd --system --home "$DIR" --shell /usr/sbin/nologin "$USER_NAME"

current="$("$DIR/pocketbase" --version 2>/dev/null | awk '{print $3}' || true)"
if [ "$current" != "$VERSION" ]; then
  tmp="$(mktemp -d)"
  zip="pocketbase_${VERSION}_linux_amd64.zip"
  curl -fsSL -o "$tmp/$zip" "https://github.com/pocketbase/pocketbase/releases/download/v${VERSION}/${zip}"
  curl -fsSL -o "$tmp/checksums.txt" "https://github.com/pocketbase/pocketbase/releases/download/v${VERSION}/checksums.txt"
  (cd "$tmp" && grep " ${zip}\$" checksums.txt | sha256sum -c -)
  python3 - "$tmp/$zip" "$tmp" <<'PY'
import sys, zipfile
zipfile.ZipFile(sys.argv[1]).extract('pocketbase', sys.argv[2])
PY
  install -m 0755 "$tmp/pocketbase" "$DIR/pocketbase"
  rm -rf "$tmp"
fi
chown -R "$USER_NAME:$USER_NAME" "$DIR/pb_data"

cat > "$UNIT" <<EOF
[Unit]
Description=Stride sync (PocketBase)
After=network.target

[Service]
User=${USER_NAME}
Group=${USER_NAME}
WorkingDirectory=${DIR}
ExecStart=${DIR}/pocketbase serve --http=127.0.0.1:8090 --dir=${DIR}/pb_data
Restart=always
RestartSec=3
LimitNOFILE=4096
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=${DIR}/pb_data

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable stride-pocketbase >/dev/null
# Остановка перед служебными командами: CLI и сервис не должны одновременно писать в SQLite.
systemctl stop stride-pocketbase

# Суперпользователь — один раз; пароль только в файле root (600), в вывод не попадает.
if [ ! -f "$ADMIN_FILE" ]; then
  # (не head|tr|head: при pipefail SIGPIPE оборвал бы скрипт)
  pass="$(python3 -c 'import secrets; print(secrets.token_urlsafe(21))')"
  runuser -u "$USER_NAME" -- "$DIR/pocketbase" superuser upsert admin@stride.local "$pass" --dir="$DIR/pb_data" >/dev/null
  (umask 077 && printf 'admin@stride.local\n%s\n' "$pass" > "$ADMIN_FILE")
fi

systemctl start stride-pocketbase

for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:8090/api/health >/dev/null 2>&1; then
    echo "PocketBase ${VERSION}: работает на 127.0.0.1:8090"
    exit 0
  fi
  sleep 0.5
done
echo "PocketBase не ответил" >&2
journalctl -u stride-pocketbase -n 20 --no-pager >&2
exit 1
