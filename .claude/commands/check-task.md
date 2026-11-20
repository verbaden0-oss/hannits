# /check-task — проверки перед коммитом задачи

Выполни по порядку и остановись на первой неудаче (покажи причину, `файл:строка`, и исправь, если это часть текущей задачи):

```powershell
bun scripts/dev_tools/audit_stride.ts --summary   # ошибок должно быть 0
bun run test                                      # все зелёные
bun run build                                     # tsc -b (src + scripts) и vite build без ошибок
```

Или одной командой без сети: `bun scripts/dev_tools/eval_gate.ts --no-live`.

Если задача трогает интерфейс — после этого `/eval-pwa`.
Итог — три строки: аудит (ошибок / долг), тесты (N/N), сборка (precache). Затем — финиш по скиллу `task-delivery-protocol` (коммит `#№ описание`, `TASKS.md`, запись сверху `NOTES.md`).
