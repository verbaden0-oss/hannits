# Хирургическое добавление CORS для capacitor://localhost в живой Nginx Stride.
# НЕ трогает /srv/stride/dist, stride-telegram, stride-pocketbase и соседний сервис :8000.
param(
  [string]$HostIp = '91.239.206.123',
  [int]$SshPort = 22200,
  [string]$SshUser = 'root',
  [string]$SshKey = "$env:USERPROFILE\.ssh\stop_protocol_deploy"
)

$ErrorActionPreference = 'Stop'
if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) { throw 'ssh не найден (нужен OpenSSH-клиент Windows)' }
if (-not (Test-Path $SshKey)) {
  if (Test-Path "$env:USERPROFILE\.ssh\id_ed25519") {
    $SshKey = "$env:USERPROFILE\.ssh\id_ed25519"
  } else {
    throw "SSH-ключ не найден: $SshKey"
  }
}

$script = @'
# apply-capacitor-cors
set -euo pipefail
STAMP="$(date -u +%Y%m%d_%H%M%S)"
BACKUP="/srv/stride/backups/nginx-cors-$STAMP"
SITE="/etc/nginx/sites-available/stride"
TG_SNIPPET="/etc/nginx/snippets/stride-telegram.conf"
MAP_CONF="/etc/nginx/conf.d/stride-cors-map.conf"
CORS_SNIPPET="/etc/nginx/snippets/stride-capacitor-cors.conf"

mkdir -p "$BACKUP" /etc/nginx/snippets /etc/nginx/conf.d
chmod 700 "$BACKUP"
test -f "$SITE" && cp -a "$SITE" "$BACKUP/stride.site"
test -f "$TG_SNIPPET" && cp -a "$TG_SNIPPET" "$BACKUP/stride-telegram.conf"
test -f "$MAP_CONF" && cp -a "$MAP_CONF" "$BACKUP/stride-cors-map.conf"
test -f "$CORS_SNIPPET" && cp -a "$CORS_SNIPPET" "$BACKUP/stride-capacitor-cors.conf"

rollback() {
  echo "Rolling back Nginx CORS edits from $BACKUP" >&2
  if [ -f "$BACKUP/stride.site" ]; then cp -a "$BACKUP/stride.site" "$SITE"; fi
  if [ -f "$BACKUP/stride-telegram.conf" ]; then cp -a "$BACKUP/stride-telegram.conf" "$TG_SNIPPET"; fi
  if [ -f "$BACKUP/stride-cors-map.conf" ]; then cp -a "$BACKUP/stride-cors-map.conf" "$MAP_CONF"; else rm -f "$MAP_CONF"; fi
  if [ -f "$BACKUP/stride-capacitor-cors.conf" ]; then cp -a "$BACKUP/stride-capacitor-cors.conf" "$CORS_SNIPPET"; else rm -f "$CORS_SNIPPET"; fi
  nginx -t && systemctl reload nginx
}
trap rollback ERR

cat > "$MAP_CONF" <<'EOF'
map $http_origin $stride_cors_origin {
    default "";
    "capacitor://localhost" "capacitor://localhost";
    "ionic://localhost" "ionic://localhost";
}
EOF

cat > "$CORS_SNIPPET" <<'EOF'
if ($request_method = OPTIONS) {
    add_header Access-Control-Allow-Origin $stride_cors_origin always;
    add_header Access-Control-Allow-Methods "GET, POST, PUT, PATCH, DELETE, OPTIONS" always;
    add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;
    add_header Access-Control-Max-Age 86400 always;
    add_header Content-Length 0;
    add_header Content-Type text/plain;
    return 204;
}
proxy_hide_header Access-Control-Allow-Origin;
proxy_hide_header Access-Control-Allow-Methods;
proxy_hide_header Access-Control-Allow-Headers;
add_header Access-Control-Allow-Origin $stride_cors_origin always;
add_header Access-Control-Allow-Methods "GET, POST, PUT, PATCH, DELETE, OPTIONS" always;
add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;
add_header Vary Origin always;
EOF

python3 - "$SITE" "$TG_SNIPPET" <<'PY'
import pathlib, re, sys

site_path = pathlib.Path(sys.argv[1])
tg_path = pathlib.Path(sys.argv[2])
cors_line = "include /etc/nginx/snippets/stride-capacitor-cors.conf;"

if site_path.exists():
    text = site_path.read_text()
    if cors_line not in text:
        pattern = re.compile(r'(location\s+~\s+\^/api/\([^\n]*\n\s*include\s+/etc/nginx/snippets/stride-security\.conf;)')
        new_text, count = pattern.subn(r'\1\n        ' + cors_line, text, count=1)
        if count != 1:
            raise SystemExit(f"Could not patch PocketBase location in {site_path}")
        site_path.write_text(new_text)

if tg_path.exists():
    tg_text = tg_path.read_text()
    if cors_line not in tg_text:
        pattern = re.compile(r'(location\s+\^~\s+/api/telegram/\s*\{\s*\n\s*include\s+/etc/nginx/snippets/stride-security\.conf;)')
        new_tg, count = pattern.subn(r'\1\n    ' + cors_line, tg_text, count=1)
        if count != 1:
            raise SystemExit(f"Could not patch Telegram location in {tg_path}")
        tg_text = new_tg
    if "proxy_buffering off;" not in tg_text:
        tg_text = tg_text.replace("proxy_pass http://127.0.0.1:8099;", "proxy_buffering off;\n    proxy_pass http://127.0.0.1:8099;", 1)
    tg_path.write_text(tg_text)
PY

nginx -t
systemctl reload nginx
trap - ERR
echo "CORS enabled for capacitor://localhost. Backup: $BACKUP"
'@

$sshOpts = @('-p', "$SshPort", '-i', $SshKey, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=12')
$target = "${SshUser}@${HostIp}"
$scriptUnix = ($script -replace "`r`n", "`n").TrimStart([char]0xFEFF)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$scriptUnix | ssh @sshOpts $target "bash -s"
