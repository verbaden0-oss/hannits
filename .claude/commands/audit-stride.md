# /audit-stride — статический аудит архитектуры и долга

Запусти и разбери результат:

```powershell
bun scripts/dev_tools/audit_stride.ts $ARGUMENTS
```

Аргументы (необязательно): `--summary` — только счётчики, `--rule=<id,…>` — выбранные правила, `--strict` — долг тоже ошибка, `--json` — машиночитаемо.

1. **Ошибки** (`no-any`, `layer-*`, `engine-impure`, `empty-catch`) — чинить сразу по скиллу `stride-arch-guard`.
2. **Долг** сгруппирован по задачам: #61 — токены (`px-arbitrary`, `raw-color`, `inline-size`, `press-scale`, `css-raw-value`), #62 — тексты и слои (`text-outside-ru`, `screen-logic`, `layer-design-state`, `layer-state-design`, `double-cast`). Не исправлять попутно без задачи — только доложить числа и самые заметные места `файл:строка`.
3. Ответ — коротко: ошибок N, долг M (по задачам), что требует внимания.
