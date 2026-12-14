# Редизайн «Орбита» — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Перевести весь интерфейс Stride на стиль «Орбита» (тёмная и светлая темы) без изменения функций.

**Architecture:** Палитра и материал меняются в `src/design/tokens.css` и утилитах `src/index.css` — экраны берут цвета только из токенов, поэтому новый вид доходит до всех ~110 экранов. Общие компоненты `src/design/components/` получают новую форму. Характерные блоки перерисовываются вручную: герой «Сегодня» (новый компонент `OrbitDial`), полоса недели, шапка, плитки, таб-бар, заставка, экран входа. Затем проход по всем экранам по скриншотам 375 px в обеих темах.

**Tech Stack:** React 19, Tailwind 4 (`@theme`, `@utility`), framer-motion (пресеты `motion.ts`), lucide-react, Vitest, Playwright (`test:ui`).

**Spec:** `docs/superpowers/specs/2026-12-14-orbita-redesign-design.md`

## Global Constraints

- Цвета и размеры — только токены `--stride-*`; в экранах ноль hex-цветов и ноль `[Npx]`.
- Анимации — только пресеты `src/design/motion.ts`; при reduced-motion — появление.
- Тексты — `src/content/ru/`; новые подписи добавлять туда же.
- Слои `screens → state → engine → db`; логику состояния, движка и базы не менять.
- Зависимости, lock-файлы, сервер, схема, синхронизация — без изменений.
- Касание ≥ 44 px; основной текст контраст ≥ 4.5:1 на фоне и карточке в обеих темах.
- На GitHub и сайт не отправлять без разрешения владельца.

## Review Focus

1. Крупный шрифт (`textScaleCss` из `test:ui`): герой «Сегодня» с длинным названием шага «Сейчас» не должен обрезаться и наезжать на кольцо — шаг уходит под кольцо.
2. Нет привычек на сегодня / нет плана: циферблат показывает «нет плана» без деления на ноль, герой не пустой.
3. Тёмная тема: внутренние блики, которые раньше брали `on-accent` (белый), не должны стать тёмными — для них отдельный токен `highlight`.
4. Переключение темы на лету и `theme-color` строки состояния совпадают с новым фоном.
5. Длинные названия плиток «Опоры» и привычек — перенос на 2 строки, а не обрыв на полуслове.

---

### Task 1: Палитра и материал

**Files:**
- Modify: `src/design/tokens.css`, `src/index.css`, `index.html` (цвета `theme-color`)
- Create: `src/design/tokens.test.ts`

**Interfaces:**
- Produces: токены `--stride-color-highlight` (белый блик), `--stride-color-accent-soft` (лавандовая заливка), `--stride-color-glow` (цвет свечения), `--stride-color-card-raised`; Tailwind-цвета `highlight`, `accent-soft`, `card-raised`; значения из спеки: тёмная — фон `#11101f`, карточка `#1d1b33`, акцент `#b4a7ff`, текст на акценте `#16142c`; светлая — фон `#f3f1fa`, карточка `#ffffff`, акцент `#5b46d6`, текст на акценте `#ffffff`. Скругления: плитка 26, карточка 24, кнопка 16.

- [ ] **Step 1: Тест контраста** — `tokens.test.ts` читает `tokens.css`, разбирает hex-значения `:root` и `:root[data-theme='dark']` и проверяет: `label` на `background` и `card` ≥ 4.5; `accent` на `background` и `card` ≥ 4.5 (акцент используется как текст); `on-accent` на `accent` ≥ 4.5; `danger`/`success`/`warning` на `card` ≥ 3.
- [ ] **Step 2:** `bunx vitest run src/design/tokens.test.ts` — FAIL (старый синий на светлом фоне `#f2f1f7` даёт < 4.5 для accent).
- [ ] **Step 3:** Новые значения в `tokens.css`, ambient по времени суток в фиолетово-синей гамме, свечения вместо теней; в `index.css` — `surface`, `glass`, `tile-tint`, `ai-orb`, `ambient` на новых токенах; все `on-accent`-блики → `highlight`.
- [ ] **Step 4:** тест PASS; `bun run build` проходит.
- [ ] **Step 5:** Коммит.

### Task 2: Общие компоненты

**Files:** Modify: `src/design/components/{Button,Card,Chip,Segmented,Toggle,Slider,Sheet,ListRow,LargeTitle,TabBar,EntityTile,FlipTile,ActionMenu,ConfirmSheet,Wizard,WeekdayPicker,HeatMap}.tsx`; Test: `Button.test.tsx`

**Interfaces:**
- Consumes: токены Task 1.
- Produces: `Button` variant `primary` — пилюля `rounded-full`, `secondary` — тональная `bg-accent-soft text-accent`; новые видимые формы остальных компонентов без смены их props.

- [ ] **Step 1:** В `Button.test.tsx` добавить: primary содержит `rounded-full` и `bg-accent`, secondary содержит `bg-accent-soft`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Перерисовать компоненты; `SectionTitle` — заголовок + место для ссылки справа; таб-бар — капсула цвета карточки со свечением, шар Наставника с градиентом акцента.
- [ ] **Step 4:** `bunx vitest run src/design` PASS, сборка.
- [ ] **Step 5:** Коммит.

### Task 3: Циферблат и герой «Сегодня»

**Files:**
- Create: `src/design/components/OrbitDial.tsx`, `src/design/components/OrbitDial.test.tsx`, `src/screens/today/TodayHero.tsx`
- Modify: `src/design/components/index.ts`, `src/screens/today/index.tsx`, `src/screens/today/WeekStrip.tsx`, `src/screens/today/NowCard.tsx`, `src/content/ru/` (раздел today, только новые подписи)

**Interfaces:**
- Produces: `OrbitDial({ main: RingValue, inner?: RingValue[], center: ReactNode, label: string, size?: number | string })` — внешнее кольцо с делениями (60) и точкой-маркером на конце дуги, внутренние тонкие дуги; `TodayHero({ view: TodayView, nowStep: NowStep | null, nowReason: string | null, onNowAction: (s: NowStep) => void })` — карточка: циферблат слева (привычки снаружи, практика и рефлексия внутри), справа статус и шаг «Сейчас» с кнопкой; полоса недели и `PlanCard` под ними.

- [ ] **Step 1:** Тест `OrbitDial`: `renderToStaticMarkup` содержит `role="img"` и переданный `aria-label`; 60 делений (`data-tick`); при `ratio: 1.4` маркер на 100%, при `hasPlan: false` нет маркера.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Реализовать `OrbitDial`, `TodayHero`; `WeekStrip` — пилюли «Пн / 14» с мини-дугой прогресса, сегодня залито акцентом; шапка «Сегодня» — пилюля SOS (иконка + «SOS»), кнопки Наставника и «+» остаются. `NowCard` остаётся для других мест, если используется.
- [ ] **Step 4:** Тест PASS; скриншоты `/today` 375 px в обеих темах и с крупным шрифтом.
- [ ] **Step 5:** Коммит.

### Task 4: Плитки и карточки разделов

**Files:** Modify: `src/screens/today/HabitTile.tsx`, `src/design/components/EntityTile.tsx`, `src/screens/plan/TaskTile.tsx`, плитки `src/screens/recovery/*Tile*.tsx`, `src/screens/journal/*`.

- [ ] **Step 1:** Иконка — скруглённый квадрат с заливкой цвета, отметка — кружок цвета привычки в углу, подпись «время · статус»; названия — до 2 строк (`line-clamp-2`) вместо обрыва.
- [ ] **Step 2:** `bun run test:ui` — нет наложений и выхода текста.
- [ ] **Step 3:** Коммит.

### Task 5: Проход по экранам

**Files:** экраны `src/screens/{plan,journal,chat,recovery,profile,progress,builder-habit,builder-skill,skills,session,sos,onboarding,splash,shell}/`

- [ ] **Step 1:** Снять скриншоты всех маршрутов и основных шторок (375×812, обе темы).
- [ ] **Step 2:** Исправить всё, что выбивается: остатки старого синего/серого, неровные отступы, обрезанный текст, слабый контраст. Заставка и экран входа — фон «Орбиты» и кольцо-циферблат.
- [ ] **Step 3:** Повторные скриншоты; `test:ui` PASS.
- [ ] **Step 4:** Коммит по областям.

### Task 6: Сдача

- [ ] `bun run test`, `bun run build`, `bun scripts/dev_tools/audit_stride.ts --summary`, `bun run test:ui`, `bun scripts/dev_tools/gen_agent_map.ts --check` (при расхождении `--write`).
- [ ] Запись сверху `NOTES.md`; коммит. На GitHub не отправлять.
