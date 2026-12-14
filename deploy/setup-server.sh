#!/usr/bin/env bash
# Настройка сервера Stride: nginx раздаёт статику PWA из /srv/stride/dist.
# HTTPS завершает Nginx Proxy Manager (прокси на этот порт), поэтому здесь только HTTP.
# Запускается на сервере от root: bash setup-server.sh
set -euo pipefail

PORT="${STRIDE_PORT:-8080}"
DOMAIN="${STRIDE_DOMAIN:-hannits.duckdns.org}"
ROOT="/srv/stride/dist"

if ! command -v nginx >/dev/null 2>&1; then
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y nginx
fi

mkdir -p /srv/stride /etc/nginx/snippets /etc/nginx/conf.d
chmod 755 /srv/stride

cat > /etc/nginx/conf.d/stride-cors-map.conf <<'CORSMAPEOF'
map $http_origin $stride_cors_origin {
    default "";
    "capacitor://localhost" "capacitor://localhost";
    "ionic://localhost" "ionic://localhost";
}
CORSMAPEOF

cat > /etc/nginx/snippets/stride-capacitor-cors.conf <<'CORSEOF'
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
CORSEOF

cat > /etc/nginx/snippets/stride-security.conf <<'SECEOF'
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "SAMEORIGIN" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
add_header Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" always;
SECEOF

cat > /etc/nginx/sites-available/stride <<EOF
server {
    listen ${PORT};
    server_name ${DOMAIN};

    root ${ROOT};
    index index.html;

    # Не удалять маршрут Telegram при последующих обновлениях фронтенда.
    # До установки сервиса glob не совпадает с файлами и ничего не добавляет.
    include /etc/nginx/snippets/stride-telegram*.conf;

    include /etc/nginx/snippets/stride-security.conf;

    # Сервис-воркер и манифест PWA нельзя кэшировать надолго
    location = /sw.js {
        include /etc/nginx/snippets/stride-security.conf;
        add_header Cache-Control "no-cache";
    }
    location = /sw-notify.js {
        include /etc/nginx/snippets/stride-security.conf;
        add_header Cache-Control "no-cache";
    }
    location = /manifest.webmanifest {
        include /etc/nginx/snippets/stride-security.conf;
        default_type application/manifest+json;
        add_header Cache-Control "no-cache";
    }
    location = /index.html {
        include /etc/nginx/snippets/stride-security.conf;
        add_header Cache-Control "no-cache";
    }

    # Ассеты с хэшем в имени можно кэшировать на год
    location /assets/ {
        include /etc/nginx/snippets/stride-security.conf;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # Сервер синхронизации (PocketBase на 127.0.0.1:8090). Белый список: вход/регистрация,
    # записи синхронизации, пакетная отправка, проверка здоровья. Админ-API и панель снаружи закрыты.
    location ~ ^/api/(collections/(users|stride_records)/|batch\$|health$) {
        include /etc/nginx/snippets/stride-security.conf;
        include /etc/nginx/snippets/stride-capacitor-cors.conf;
        add_header Cache-Control "no-store" always;
        client_max_body_size 10m;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$http_x_real_ip;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_hide_header X-Content-Type-Options;
        proxy_read_timeout 30s;
        proxy_pass http://127.0.0.1:8090;
    }
    location /api/ {
        return 404;
    }
    location /_/ {
        return 404;
    }

    # Отдельный инструмент владельца (vps-desk): файл лежит только на сервере, подключение не удалять.
    include /etc/nginx/snippets/vps-desk*.conf;

    # SPA: маршруты React Router отдают index.html
    location / {
        include /etc/nginx/snippets/stride-security.conf;
        try_files \$uri \$uri/ /index.html;
    }

    gzip on;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml;
}
EOF

ln -sf /etc/nginx/sites-available/stride /etc/nginx/sites-enabled/stride
rm -f /etc/nginx/sites-enabled/default

nginx -t
systemctl enable nginx
systemctl reload nginx

echo "Готово: nginx слушает порт ${PORT}, корень ${ROOT} (домен ${DOMAIN})"
