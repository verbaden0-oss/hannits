---
name: stride-arch-guard
description: Контроль архитектуры Stride — однонаправленные слои screens → state → engine → db, чистота src/engine, ноль any. Использовать перед коммитом, при новых импортах между папками src/, при правках движка и при задаче #62 (слои).
---

# Страж архитектуры Stride

## 1. Автоматическая проверка (всегда первой)
```powershell
bun scripts/dev_tools/audit_stride.ts --rule=no-any,layer-screens-db,layer-engine-import,layer-state-screens,layer-db-upward,engine-impure,empty-catch
```
Ошибок должно быть 0. Долг по слоям (`screen-logic`, `layer-design-state`, `layer-state-design`, `double-cast`) — задача #62:
```powershell
bun scripts/dev_tools/audit_stride.ts --rule=screen-logic,layer-design-state,layer-state-design,double-cast
```

## 2. Правила слоёв
| Слой | Можно | Нельзя |
| --- | --- | --- |
| `src/screens` | хранилища, `design`, `content`, `import type` из `db/types`, `engine/dates` для форматирования | значения из `src/db`, `dexie`, агрегаты данных (`filter/reduce/sort` по данным хранилищ) |
| `src/state` | `db`, `engine`, `content` (тосты), другие хранилища | экраны; значения из `design` |
| `src/engine` | только `import type` из `db/types`, другие модули движка | React, Zustand, Dexie, `state`, `design`, `content`; `Date.now`, `new Date`, `Math.random`, `window`, `document`, `localStorage` (исключение — `engine/dates.ts`) |
| `src/db` | `engine` (даты), типы | `state`, `screens`, `design`, React |

## 3. Как чинить нарушения
- **Расчёт в экране** → хук-представление в `src/state` (образец — `state/today.ts: useToday`, `state/progress.ts: useProgress`): экран получает готовые числа и списки. Чистая формула → функция в `src/engine` с тестом.
- **Время или случайность в движке** → параметр `today: DateString` / `rng: () => number`; хранилище передаёт `today()` / `Math.random`.
- **`any`** → `unknown` + проверка формы (образец — `db/backup.ts: shape`). `as unknown as` — только после такой проверки и с комментарием-обоснованием.
- **Тип из дизайна в хранилище** → перенести тип в `db/types.ts` или в модуль хранилища, компонент импортирует его оттуда.
- Осознанное исключение: `// audit-allow: <rule> — причина` на строке или над ней. Без причины не ставить.

## 4. Готово, когда
`audit_stride.ts` — 0 ошибок, `bun run test` и `bun run build` зелёные, новый модуль движка покрыт тестом рядом (`*.test.ts`).
