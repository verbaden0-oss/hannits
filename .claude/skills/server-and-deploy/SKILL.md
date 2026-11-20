---
name: server-and-deploy
description: Сервер и деплой Stride — сборка, выкладка статики на hannits.duckdns.org (LXC, nginx за Nginx Proxy Manager), проверка продакшена scripts/verify_live.py и границы вокруг соседнего проекта «Стоп-Протокол». Использовать, когда владелец просит задеплоить, откатить или проверить сайт.
---

# Сервер и деплой Stride

**Деплой и любые действия на сервере — только по прямой просьбе владельца.**

## Карта
- LXC Debian 12 `192.168.5.67`; SSH `root@91.239.206.123:22200`, ключ `~/.ssh/stop_protocol_deploy` (алиас `stopprotocol`).
- nginx `:8080`, конфиг `/etc/nginx/sites-available/stride` — его **перезаписывает** `deploy/setup-server.sh` при каждом деплое (правки конфига вносить в скрипт, не на сервере).
- Статика `/srv/stride/dist`, прошлая версия `/srv/stride/dist.old`, архивы `/srv/stride/backups/stride-{dist,project}-<UTC-время>.tar.gz`.
- Nginx Proxy Manager: хост 1142 `hannits.duckdns.org` → `192.168.5.67:8080`, Let's Encrypt (id 732), Force SSL, HTTP/2.

## Синхронизация (PocketBase)
- Сервис `stride-pocketbase` (systemd), пользователь `stride-pb`, слушает только `127.0.0.1:8090`, данные `/srv/stride/pocketbase/pb_data`, встроенный бэкап в 03:00, хранит 7 (`pb_data/backups`).
- Ставит и обновляет `deploy/setup-pocketbase.sh` (часть деплоя; версия — `PB_VERSION`, по умолчанию 0.40.6; бинарник проверяется по `checksums.txt`).
- Nginx Stride пропускает только `/api/health`, `/api/collections/(users|stride_records)/…`, `/api/batch`; остальное `/api/` и `/_/` — 404 (правка — в `setup-server.sh`).
- Коллекция, правила, лимиты, бэкапы — `scripts/dev_tools/pb_setup.ts` через туннель:
  ```powershell
  $tunnel = Start-Process ssh -ArgumentList '-p','22200','-i',"$env:USERPROFILE\.ssh\stop_protocol_deploy",'-N','-L','18090:127.0.0.1:8090','root@91.239.206.123' -WindowStyle Hidden -PassThru
  $l = ssh -p 22200 -i $env:USERPROFILE\.ssh\stop_protocol_deploy root@91.239.206.123 "cat /root/stride-pocketbase-admin.txt"
  $env:PB_URL='http://127.0.0.1:18090'; $env:PB_ADMIN_EMAIL=$l[0]; $env:PB_ADMIN_PASSWORD=$l[1]; bun scripts/dev_tools/pb_setup.ts
  Stop-Process -Id $tunnel.Id
  ```
  Пароль суперпользователя не печатать и не писать в чат/NOTES.
- Проверка: `bun scripts/dev_tools/eval_gate.ts --only=live` (здоровье API, закрытые пути, пустой анонимный список) и `PB_URL=https://hannits.duckdns.org bun scripts/dev_tools/sync_smoke.ts` → затем `pb_cleanup_smoke.ts` через туннель.

## Граница: «Стоп-Протокол» не трогать
Порт `:8000`, `gambling-therapy-web.service`, `gambling-therapy-bot.service`, домен `ccpptt.duckdns.org` (NPM-хост 1139). Не перезапускать, не читать их логи и БД, не менять их конфиги и прокси-хосты, не освобождать порты. Команды на сервере — только в пределах `/srv/stride`, `/etc/nginx/sites-*/stride`, `/etc/nginx/snippets/stride-*`.

## Деплой
1. `bun scripts/dev_tools/eval_gate.ts --no-live` — зелёный (аудит, тесты, сборка, PWA-сборка).
2. Выложить:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File deploy\deploy.ps1
   ```
   (`pwsh` на машине нет.) Скрипт: сборка → архивы → scp → распаковка, копии, `setup-server.sh` (`nginx -t` + reload).
3. Проверить:
   ```powershell
   python scripts/verify_live.py
   bun scripts/dev_tools/eval_gate.ts --only=live
   ```
   Ждём: все маршруты 200 с `<div id="root">`, `sw.js`/manifest с `no-cache`, manifest `application/manifest+json`, **«на сайте та же сборка, что в dist»**, `ccpptt.duckdns.org` — 200.
4. Запись в `NOTES.md`: что выложено, результат проверки, имя архива копии.

## Откат
```powershell
ssh -p 22200 -i $env:USERPROFILE\.ssh\stop_protocol_deploy root@91.239.206.123 "cd /srv/stride && rm -rf dist.bad && mv dist dist.bad && mv dist.old dist && nginx -t && systemctl reload nginx"
```
Затем шаг 3. Более старая версия — распаковать нужный архив из `backups/` в `dist`.

## Заметки
- У установивших PWA новая версия ставится сама при открытии вкладки (`src/pwa.ts`); иконку на «Домой» iOS кэширует — меняется только переустановкой.
- Серверной части у Stride нет: на сервере не ставить сервисы и базы без решения владельца.
