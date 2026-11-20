---
name: design-and-content-audit
description: Замена хардкода px/цветов на токены src/design/tokens.css, анимаций — на пресеты src/design/motion.ts, текстов — на src/content/ru.ts. Использовать для задач #61 (токены) и #62 (тексты), при правке любого .tsx и при ревью вида.
---

# Токены, анимации и тексты

## 1. Найти долг
```powershell
bun scripts/dev_tools/audit_stride.ts --rule=px-arbitrary,raw-color,inline-size,press-scale,css-raw-value   # #61
bun scripts/dev_tools/audit_stride.ts --rule=text-outside-ru                                                 # #62
```

## 2. px → токены (#61)
1. Значение уже есть в шкале? Отступы — шаг 8 (`p-1`=8, `p-2`=16, `gap-0.5`=4, `mt-0.5`=4); радиусы — `rounded-card` (20), `rounded-button` (14), `rounded-full`; текст — `text-large-title/title/body/caption/tab-label`. Тогда просто класс.
2. Нет — **сначала токен** в `src/design/tokens.css` с комментарием, зачем (`--stride-toggle-width: 51px; /* iOS UISwitch */`), потом класс `w-[var(--stride-toggle-width)]`. Одинаковые размеры в разных местах — один токен (например, кружки этапов 28 px в `SkillScreen` и `builder-skill` → `--stride-step-dot`).
3. Повторяющиеся сочетания — утилита `@utility` в `src/index.css` (образцы: `touch`, `field`, `row-separator`).
4. Цвета: только `bg-*/text-*` из `@theme` (`card`, `label`, `accent`, `fill`, `success`, `ring-*-label`…). Белый на акценте — `text-on-accent`; тени — утилиты Tailwind (`shadow-md`), а не `rgba()` в стилях. SVG: `stroke="currentColor"` + цвет классом.
5. Размеры в `style={{}}` — только вычисляемые (`--fill`, ширина прогресса); фиксированные — токеном.
6. CSS вне `tokens.css` (`index.css`, `splash.css`): сырые px ≥ 3 и hex — в токены.

## 3. Анимации
- Только `useMotion()` из `src/design/motion.ts`: `m.spring`, `m.press.whileTap` (0.96), `m.sheet`, `m.stack`, `m.fade`. Своё `transition={{ duration }}` — только с комментарием, почему пресет не подходит (образец — шаг мастера в `Wizard.tsx`).
- `active:scale-*` в классах → `motion.*` + `whileTap={m.press.whileTap}`. Если у элемента есть свой `transform` (центровка `-translate-x-1/2`), оборачивать: transform анимации перезаписывает классовый (см. `TabBar.tsx`).
- Reduced-motion обеспечивают пресеты; не проверять `matchMedia` вручную в компонентах.

## 4. Тексты (#62)
- Всё, что видит человек, включая `aria-label`, тосты и ошибки, — ключ в `src/content/ru.ts`; склонения — `plural(n, one, few, many)`; даты — `formatDate`.
- Движок и база хранят **ключи**, а не русские строки: названия этапов, достижений. Это меняет данные в Dexie → новая версия схемы с `upgrade`, который переводит старые названия в ключи, и тест миграции.
- Ошибки слоя данных — коды (`throw new BackupError('not-stride')`), текст подбирает экран через `ru`.
- Эвристики языка (`engine/goal.ts`: окончания глаголов, единицы меры) — это данные проверки цели, не интерфейс: перенести в `src/content/goalLexicon.ts` или пометить `audit-allow` с причиной.

## 5. Проверка
`/check-task`, затем экран в панели браузера по скиллу `ios-pwa-verification` (обе темы — цвета токенов меняются через `data-theme` на `<html>`: светлые в `:root`, тёмные в `:root[data-theme='dark']`).
