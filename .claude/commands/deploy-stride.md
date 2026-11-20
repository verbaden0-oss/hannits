# /deploy-stride — выкладка на hannits.duckdns.org

Только по прямой просьбе владельца. Порядок — скилл `server-and-deploy`:

1. `bun scripts/dev_tools/eval_gate.ts --no-live` — должен быть «ГЕЙТ ПРОЙДЕН».
2. `powershell -NoProfile -ExecutionPolicy Bypass -File deploy\deploy.ps1`
3. `python scripts/verify_live.py` и `bun scripts/dev_tools/eval_gate.ts --only=live` — все проверки PASS, «на сайте та же сборка, что в dist», `https://ccpptt.duckdns.org/` — 200 (соседний «Стоп-Протокол» не задет).
4. Запись в `NOTES.md`: что выложено, результат проверок, имя архива в `/srv/stride/backups/`.

При сбое — откат из скилла (`dist.old`), снова шаг 3, доложить владельцу.
