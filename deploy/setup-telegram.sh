#!/usr/bin/env bash
# Install ONLY Stride Telegram and its proxy. Does not restart or modify PocketBase.
# Usage: bash setup-telegram.sh /srv/stride/telegram-stage-<release>
set -euo pipefail
stage="${1:?staging directory required}"
case "$stage" in /srv/stride/telegram-stage-*) ;; *) echo "Invalid staging directory" >&2; exit 2;; esac
test "$(id -u)" = 0
test -x "$stage/stride-telegram"
test -f "$stage/telegram.env"
test -f "$stage/dist/index.html"
test -f /etc/nginx/sites-available/stride
systemctl is-active --quiet stride-pocketbase

release="$(date -u +%Y%m%d_%H%M%S)"
home=/srv/stride/telegram
backup="/srv/stride/backups/telegram-$release"
site=/etc/nginx/sites-available/stride
snippet=/etc/nginx/snippets/stride-telegram.conf
unit=/etc/systemd/system/stride-telegram.service
mkdir -p "$backup" "$home/data" /etc/nginx/snippets
chmod 700 "$backup"
cp -a "$site" "$backup/nginx-stride"
cp -a /srv/stride/dist "$backup/dist"
for name in "$snippet" "$unit" "$home/stride-telegram" "$home/telegram.env" /srv/stride/setup-server.sh; do
  test ! -f "$name" || cp -a "$name" "$backup/$(basename "$name")"
done
was_active=false
systemctl is-active --quiet stride-telegram && was_active=true
switched=false
success=false
rollback() {
  if [ "$success" != true ]; then
    echo "Activation failed; restoring Stride files." >&2
    systemctl stop stride-telegram 2>/dev/null || true
    cp -a "$backup/nginx-stride" "$site"
    for name in "$snippet" "$unit" "$home/stride-telegram" "$home/telegram.env" /srv/stride/setup-server.sh; do
      old="$backup/$(basename "$name")"
      if [ -f "$old" ]; then cp -a "$old" "$name"; else rm -f "$name"; fi
    done
    if [ "$switched" = true ]; then
      if [ -d /srv/stride/dist ] && [ ! -d "$stage/dist" ]; then
        mv /srv/stride/dist "$stage/dist"
      fi
      cp -a "$backup/dist" /srv/stride/dist
    fi
    systemctl daemon-reload
    if [ "$was_active" = true ]; then systemctl start stride-telegram; fi
    nginx -t && systemctl reload nginx
  fi
}
trap rollback EXIT

id -u stride-telegram >/dev/null 2>&1 ||
  useradd --system --home "$home" --shell /usr/sbin/nologin stride-telegram
chown stride-telegram:stride-telegram "$home/data"
chmod 700 "$home/data"
chmod 755 "$home"
install -m 0755 "$stage/deploy/setup-server.sh" /srv/stride/setup-server.sh
install -m 0755 "$stage/stride-telegram" "$home/stride-telegram.next"
mv -f "$home/stride-telegram.next" "$home/stride-telegram"
# Keep the existing encryption key and unmanaged variables (including VAPID_*) across updates.
if [ -f "$home/telegram.env" ]; then
  python3 - "$home/telegram.env" "$stage/telegram.env" <<'PY'
import pathlib, sys
old_path, new_path = map(pathlib.Path, sys.argv[1:])

def parse_entries(text):
    entries = []
    for line in text.splitlines():
        trimmed = line.strip()
        if not trimmed or trimmed.startswith('#') or '=' not in line:
            entries.append((None, line))
        else:
            k = line.split('=', 1)[0].strip()
            entries.append((k, line))
    return entries

old_entries = parse_entries(old_path.read_text())
new_entries = parse_entries(new_path.read_text())

old_map = {k: line for k, line in old_entries if k is not None}

if "SESSION_SECRET" in old_map:
    session_secret_line = old_map["SESSION_SECRET"]
elif any(k == "SESSION_SECRET" for k, _ in new_entries):
    session_secret_line = next(line for k, line in new_entries if k == "SESSION_SECRET")
else:
    raise SystemExit("Existing SESSION_SECRET is missing; refusing to replace encryption key")

final_lines = []
handled = set()

# Process new file entries, preserving old SESSION_SECRET
for k, line in new_entries:
    if k == "SESSION_SECRET":
        final_lines.append(session_secret_line)
        handled.add("SESSION_SECRET")
    elif k is not None:
        final_lines.append(line)
        handled.add(k)
    else:
        final_lines.append(line)

# Preserve all unmanaged keys from old file (e.g. VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, etc.)
for k, line in old_entries:
    if k is not None and k not in handled:
        final_lines.append(line)
        handled.add(k)

new_path.write_text("\n".join(final_lines) + "\n")
PY
fi
install -o root -g root -m 0600 "$stage/telegram.env" "$home/telegram.env"
rm -f "$stage/telegram.env"

cat > "$unit" <<'UNIT'
[Unit]
Description=Stride personal Telegram reminders
After=network-online.target stride-pocketbase.service
Wants=network-online.target

[Service]
Type=simple
User=stride-telegram
Group=stride-telegram
WorkingDirectory=/srv/stride/telegram
EnvironmentFile=/srv/stride/telegram/telegram.env
EnvironmentFile=-/srv/stride/telegram/coach.env
Environment=NODE_ENV=production
Environment=POCKETBASE_URL=http://127.0.0.1:8090
Environment=TELEGRAM_DATA_PATH=/srv/stride/telegram/data/notifications.sqlite
Environment=TELEGRAM_PORT=8099
ExecStart=/srv/stride/telegram/stride-telegram
Restart=on-failure
RestartSec=5
TimeoutStopSec=45
UMask=0077
NoNewPrivileges=true
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictSUIDSGID=true
LockPersonality=true
MemoryMax=384M
LimitNOFILE=4096

[Install]
WantedBy=multi-user.target
UNIT
# Unprivileged LXC rejects systemd mount namespaces (226/NAMESPACE).
# Do not loosen the host/container policy to run this one service.
if ! systemd-detect-virt --container >/dev/null 2>&1; then
cat >> "$unit" <<'HARDENING'

[Service]
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/srv/stride/telegram/data
InaccessiblePaths=-/srv/stride/pocketbase -/srv/stride/backups
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
HARDENING
fi

cat > "$snippet" <<'NGINX'
location ^~ /api/telegram/ {
    include /etc/nginx/snippets/stride-security.conf;
    include /etc/nginx/snippets/stride-capacitor-cors.conf;
    add_header Cache-Control "no-store" always;
    client_max_body_size 64k;
    proxy_buffering off;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $http_x_real_ip;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_read_timeout 45s;
    proxy_hide_header X-Content-Type-Options;
    proxy_pass http://127.0.0.1:8099;
}
NGINX
python3 - "$site" <<'PY'
import pathlib, sys
path = pathlib.Path(sys.argv[1])
text = path.read_text()
if "/etc/nginx/snippets/stride-telegram" not in text:
    anchor = "    index index.html;"
    if text.count(anchor) != 1:
        raise SystemExit("Unexpected Stride nginx config; refusing automatic edit")
    text = text.replace(anchor, anchor + "\n\n    include /etc/nginx/snippets/stride-telegram*.conf;", 1)
    path.write_text(text)
PY

nginx -t
systemctl daemon-reload
systemctl restart stride-telegram
healthy=false
for i in $(seq 1 25); do
  if curl -fsS http://127.0.0.1:8099/api/telegram/health >/dev/null 2>&1; then healthy=true; break; fi
  sleep 1
done
test "$healthy" = true
code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8099/api/telegram/status)"
test "$code" = 401

systemctl reload nginx
# A successful reload command only signals the master; wait for new workers.
proxy_ready=false
for i in $(seq 1 20); do
  if curl -fsS -H 'Host: hannits.duckdns.org' http://127.0.0.1:8080/api/telegram/health >/dev/null 2>&1; then
    proxy_ready=true
    break
  fi
  sleep 1
done
test "$proxy_ready" = true
code="$(curl -s -H 'Host: hannits.duckdns.org' -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/api/telegram/status)"
test "$code" = 401
curl -fsS http://127.0.0.1:8090/api/health >/dev/null

# Keep previous hashed chunks available to clients with an older open PWA.
if [ -d /srv/stride/dist/assets ]; then
  cp -an /srv/stride/dist/assets/. "$stage/dist/assets/"
fi
chmod -R a+rX "$stage/dist"
mv /srv/stride/dist "$stage/dist-previous"
switched=true
mv "$stage/dist" /srv/stride/dist
curl -fsS -H 'Host: hannits.duckdns.org' http://127.0.0.1:8080/index.html >/dev/null
systemctl enable stride-telegram >/dev/null
success=true
trap - EXIT
rm -rf "$stage/dist-previous"
printf 'Stride Telegram activated. Backup: %s\n' "$backup"
systemctl is-active stride-telegram
