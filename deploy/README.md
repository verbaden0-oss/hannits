# Деплой Stride (задача 10)

Инфраструктура владельца: LXC Debian 12 (`192.168.5.67`, SSH на публичном `91.239.206.123:22200`),
домен `hannits.duckdns.org`, обратный прокси Nginx Proxy Manager на публичных 80/443.

## Схема

```
телефон → https://hannits.duckdns.org
        → NPM (Let's Encrypt, Force SSL)
        → http://192.168.5.67:8080
        → nginx в контейнере → /srv/stride/dist
```

## Разовый шаг: прокси-хост в NPM

В [NPM](https://npm.proxmox.ge) → Hosts → Proxy Hosts → Add:

- Domain Names: `hannits.duckdns.org`
- Forward Hostname / IP: `192.168.5.67`, Forward Port: `8080`
- SSL: Request a new SSL Certificate → Force SSL → HTTP/2 → Save

После этого по адресу `https://hannits.duckdns.org` должен открыться Stride
(пока контейнер пуст — ошибка 502, это нормально до первого деплоя).

## Деплой (владелец запускает в терминале)

```powershell
# из корня проекта; pwsh не обязателен — хватает встроенного powershell
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\deploy.ps1
python scripts/verify_live.py   # проверка живого стенда
```

Скрипт собирает `dist`, упаковывает в архив и по SSH-ключу `~/.ssh/stop_protocol_deploy`
(без пароля) заливает на сервер и настраивает nginx на порту 8080. На сервере остаётся
только nginx, никаких сервисов с открытым интернетом внутри контейнера нет.

### Только обновление интерфейса из Replit

Для интерфейсных изменений без обновления PocketBase, Telegram или конфигурации Nginx:

```bash
bun run deploy:ui
python3 scripts/verify_live.py
```

Команда собирает только `dist`, проверяет архив до замены и сохраняет копию прежнего
интерфейса в `/srv/stride/backups/`. Ключ SSH и список доверенных хостов берутся из
Replit Secrets; серверные службы и соседний сервис не перезапускаются.

## Проверка на телефоне

1. Открыть `https://hannits.duckdns.org` на iPhone и Android (Safari / Chrome).
2. Установка на экран: Safari → «Поделиться» → «На экран „Домой“»; Chrome → «Установить приложение».
3. Офлайн: включить авиарежим и открыть приложение — оболочка и каталог из кэша.

## Обновления

Повторный запуск скрипта пересобирает и заменяет `dist` (прошлая версия — `dist.old`,
архивы с меткой времени — `/srv/stride/backups/`). Service worker (`sw.js`) отдаётся с
`Cache-Control: no-cache`, новая версия ставится сама при открытии вкладки.

## Откат / обслуживание

```bash
ssh -p 22200 -i ~/.ssh/stop_protocol_deploy root@91.239.206.123
# или коротко: ssh stopprotocol
# логи: journalctl -u nginx -f
# статика: ls /srv/stride/dist
```
