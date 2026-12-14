import { safeName } from "../shared/mirror-diff.js";

const WARNING = "> Сгенерировано Stride. Правки здесь будут перезаписаны.";
const STATUS_LABEL = { done: "сделано", mini: "мини", miss: "пропуск", freeze: "заморозка", progress: "в процессе" };
const TASK_STATUS = { open: "[ ]", done: "[x]", cancelled: "[-]" };
const str = (v) => typeof v === "string" ? v : "";
const arr = (v) => Array.isArray(v) ? v : [];
const num = (v) => typeof v === "number" && Number.isFinite(v) ? v : null;
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const datePart = (v) => /^\d{4}-\d{2}-\d{2}/.test(str(v)) ? str(v).slice(0, 10) : "";
const pathKey = (path) => path.normalize("NFC").toUpperCase();
const clipStem = (s, limit) => s.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, "").replace(/[. ]+$/, "");
function yamlValue(v) {
  if (v === null || v === undefined)
    return "null";
  if (typeof v === "number" || typeof v === "boolean")
    return String(v);
  if (Array.isArray(v))
    return `[${v.map(yamlValue).join(", ")}]`;
  return JSON.stringify(String(v));
}

function note(meta, body) {
  const lines = ["---"];
  for (const [k, v] of Object.entries(meta))
    lines.push(`${k}: ${yamlValue(v)}`);
  lines.push("generated: true", "---", "", WARNING, "", body.trim(), "");
  return lines.join(`
`);
}

const inline = value => str(value).replace(/[\r\n]+/g, " ").trim();
const link = (path, label) => `[[${path.replace(/\.md$/, "")}|${inline(label).replace(/[|\[\]]/g, " ")}]]`;
const bullet = (label, value) => value ? `- **${label}:** ${value}` : null;
const lines = (...items) => items.filter((x) => x !== null && x !== undefined && x !== "").join(`
`);

function assignPaths(folder, items, titleOf, previous) {
  const used = new Set, duplicates = new Set, nextSerial = new Map;
  const pathFor = (name, suffix = "") => `${folder}/${clipStem(name, 80 - suffix.length)}${suffix}.md`;
  const entries = items.map((item) => {
    const name = safeName(titleOf(item)), key = pathKey(pathFor(name));
    if (used.has(key))
      duplicates.add(key);
    used.add(key);
    return [item.rid, name];
  });
  const paths = new Map;
  for (const [rid, name] of entries) {
    let path = pathFor(name), key = pathKey(path);
    if (duplicates.has(key) || previous.get(key) === null) {
      const tag = safeName(rid.slice(0, 4)), first = pathKey(pathFor(name, ` (${tag})`));
      let n = nextSerial.get(first) ?? 1;
      do {
        path = pathFor(name, ` (${tag}${n === 1 ? "" : `-${n}`})`);
        key = pathKey(path);
        n++;
      } while (used.has(key) || previous.get(key) === null);
      nextSerial.set(first, n);
      used.add(key);
    }
    paths.set(rid, previous.get(key) ?? path);
  }
  return paths;
}

function byTable(records) {
  const tables = new Map;
  for (const r of records) {
    if (r.deleted || typeof r.data !== "object" || r.data === null)
      continue;
    if (!tables.has(r.tbl))
      tables.set(r.tbl, []);
    tables.get(r.tbl).push(r);
  }
  for (const list of tables.values())
    list.sort((a, b) => cmp(a.rid, b.rid));
  return (name) => tables.get(name) ?? [];
}

const README = `# Stride

Это зеркало данных приложения Stride: привычки, дни, навыки, цели, дневник мыслей, тяга, разборы и терапевтические сессии.

- Файлы создаёт и обновляет мост Stride → ObsidianWeb.
- Правки здесь **перезаписываются** при следующей синхронизации. Меняй данные в Stride.
- Удалённые в Stride записи исчезают отсюда без корзины.
`;

const BASES = {
  "Базы/Привычки.base": `filters:
  and:
    - file.inFolder("Привычки")
views:
  - type: table
    name: Привычки
    order:
      - file.name
      - level
      - archived
      - days
`,
  "Базы/Дни.base": `filters:
  and:
    - file.inFolder("Дни")
views:
  - type: table
    name: Дни
    order:
      - file.name
      - mood
      - energy
      - stress
      - done
`
};

export function buildMirror(records, previousPaths = []) {
  const previous = new Map;
  for (const path of previousPaths) {
    const key = pathKey(path);
    previous.set(key, previous.has(key) ? null : path);
  }
  const titledPaths = (folder, items) => assignPaths(folder, items, (r) => r.data.title, previous);
  const datedPaths = (folder, items, dateOf) => assignPaths(folder, items, (r) => `${dateOf(r)} ${r.rid.slice(0, 6)}`, previous);
  const t = byTable(records);
  function group(table, field) {
    const groups = new Map();
    for (const row of t(table)) {
      const key = row.data[field];
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    return id => groups.get(id) ?? [];
  }
  const byHabit = group("checkins", "habitId");
  const bySkill = group("sessions", "skillId");
  const cardsBySkill = group("cards", "skillId");
  const byGoal = group("tasks", "goalId");
  const files = new Map;
  const days = new Map;
  const day = (date) => {
    if (!days.has(date))
      days.set(date, { checkins: [], reflection: null, urges: [], tasks: [], sessions: [], thoughts: [], reviews: [] });
    return days.get(date);
  };
  const habits = t("habits");
  const habitPath = titledPaths("Привычки", habits);
  const skills = t("skills");
  const skillPath = titledPaths("Навыки", skills);
  const goals = t("goals");
  const goalPath = titledPaths("Цели", goals);
  const goalTitle = new Map(goals.map(r => [r.rid, inline(r.data.title)]));
  const habitTitle = new Map(habits.map((r) => [r.rid, str(r.data.title)]));
  const skillTitle = new Map(skills.map((r) => [r.rid, str(r.data.title)]));
  for (const r of t("checkins")) {
    const date = datePart(r.data.date);
    if (date)
      day(date).checkins.push(r);
  }
  for (const r of t("reflections")) {
    const date = datePart(r.data.date);
    if (date)
      day(date).reflection = r;
  }
  for (const r of t("urgesLog")) {
    const date = datePart(r.data.date);
    if (date)
      day(date).urges.push(r);
  }
  for (const r of t("tasks")) {
    const date = datePart(r.data.date);
    if (date)
      day(date).tasks.push(r);
  }
  for (const r of t("sessions")) {
    const date = datePart(r.data.date);
    if (date)
      day(date).sessions.push(r);
  }
  const thoughtDate = (r) => datePart(r.data.date) || datePart(r.data.createdAt) || "без даты";
  const thoughtPath = datedPaths("Дневник мыслей", t("thoughtRecords"), thoughtDate);
  for (const r of t("thoughtRecords")) {
    const date = thoughtDate(r), path = thoughtPath.get(r.rid);
    if (date !== "без даты")
      day(date).thoughts.push(r);
    const d = r.data;
    files.set(path, note({ stride_table: "thoughtRecords", stride_id: r.rid, updated: r.updated, date, distortions: arr(d.distortions) }, lines(`# Мысль: ${inline(d.automaticThought) || "без текста"}`, date !== "без даты" ? `День: ${link(`Дни/${date}`, date)}` : null, "", bullet("Ситуация", str(d.situation)), bullet("Автоматическая мысль", str(d.automaticThought)), bullet("Эмоции", str(d.emotions)), bullet("За", str(d.evidenceFor)), bullet("Против", str(d.evidenceAgainst)), bullet("Сбалансированная мысль", str(d.balancedThought)), bullet("Действие", str(d.action)), bullet("Выгода мысли", str(d.payoff)), num(d.convictionBefore) !== null ? bullet("Вера до/после", `${num(d.convictionBefore)}% → ${num(d.convictionAfter) ?? "?"}%`) : null)));
  }
  const reviewDate = (r) => datePart(r.data.date) || "без даты";
  const reviewPath = datedPaths("Разборы", t("lapseReviews"), reviewDate);
  for (const r of t("lapseReviews")) {
    const d = r.data;
    const date = reviewDate(r), path = reviewPath.get(r.rid);
    if (date !== "без даты")
      day(date).reviews.push(r);
    files.set(path, note({ stride_table: "lapseReviews", stride_id: r.rid, updated: r.updated, date, episode: str(d.episodeType) || null }, lines(`# Разбор ${date}`, date !== "без даты" ? `День: ${link(`Дни/${date}`, date)}` : null, "", bullet("Что случилось", str(d.whatHappened)), bullet("Триггеры", arr(d.triggers).join(", ")), bullet("Мысли", arr(d.thoughts).join("; ")), bullet("Чувства", arr(d.feelings).join(", ")), bullet("Цепочка", arr(d.chain).join(" → ")), bullet("Точка разрыва", str(d.breakPoint)), bullet("Что помогло", arr(d.whatHelped).join(", ")), bullet("В следующий раз", str(d.nextTime)))));
  }
  const therapyDate = (r) => datePart(r.data.startedAt) || "без даты";
  const therapyPath = datedPaths("Терапия", t("therapySessions"), therapyDate);
  for (const r of t("therapySessions")) {
    const d = r.data;
    const date = therapyDate(r), path = therapyPath.get(r.rid);
    const turns = arr(d.turns).map((turn) => `**${turn?.role === "user" ? "Я" : "Наставник"}:** ${str(turn?.text)}`);
    files.set(path, note({ stride_table: "therapySessions", stride_id: r.rid, updated: r.updated, date, mode: str(d.mode), archived: d.archived === true }, lines(`# ${inline(d.title) || "Сессия"}`, date !== "без даты" ? `День: ${link(`Дни/${date}`, date)}` : null, d.summary ? `
## Итог
${str(d.summary)}` : null, arr(d.keyInsights).length ? `
## Инсайты
${arr(d.keyInsights).map((x) => `- ${str(x)}`).join(`
`)}` : null, arr(d.distortionsAddressed).length ? `
## Разобранные искажения
${arr(d.distortionsAddressed).map((x) => `- ${str(x)}`).join(`
`)}` : null, turns.length ? `
## Диалог
${turns.join(`

`)}` : null)));
  }
  for (const r of habits) {
    const d = r.data;
    const path = habitPath.get(r.rid);
    const dates = byHabit(r.rid).map((c) => datePart(c.data.date)).filter(Boolean).sort().reverse().slice(0, 30);
    files.set(path, note({ stride_table: "habits", stride_id: r.rid, updated: r.updated, level: num(d.level), archived: d.archived === true, days: arr(d.days), time: str(d.time) || null }, lines(`# ${inline(d.title)}`, "", bullet("Мини-версия", str(d.mini)), bullet("Полная версия", str(d.full)), bullet("Якорь", str(d.anchor)), bullet("Кем я становлюсь", str(d.identity)), bullet("Где", str(d.place)), bullet("Запасной план", str(d.fallback)), dates.length ? `
## Последние отметки
${dates.map((x) => `- ${link(`Дни/${x}`, x)}`).join(`
`)}` : null)));
  }
  for (const r of skills) {
    const d = r.data;
    const path = skillPath.get(r.rid);
    const sessions = bySkill(r.rid).sort((a, b) => cmp(str(b.data.date), str(a.data.date)));
    const cards = cardsBySkill(r.rid);
    files.set(path, note({ stride_table: "skills", stride_id: r.rid, updated: r.updated, kind: str(d.kind), stage: num(d.currentStage), xp: num(d.xp) }, lines(`# ${inline(d.title)}`, "", bullet("Цель", str(d.goal)), bullet("Минут за сессию", num(d.minutesPerSession) !== null ? String(d.minutesPerSession) : ""), bullet("Карточек повторения", cards.length ? String(cards.length) : ""), sessions.length ? `
## Сессии
${sessions.slice(0, 50).map((s) => `- ${link(`Дни/${datePart(s.data.date)}`, datePart(s.data.date))}: ${num(s.data.minutes) ?? "?"} мин, оценка ${num(s.data.rating) ?? "?"}${s.data.focus ? ` — ${str(s.data.focus)}` : ""}`).join(`
`)}` : null)));
  }
  for (const r of goals) {
    const d = r.data;
    const path = goalPath.get(r.rid);
    const tasks = byGoal(r.rid);
    files.set(path, note({ stride_table: "goals", stride_id: r.rid, updated: r.updated, status: str(d.status), target: str(d.targetDate) || null }, lines(`# ${inline(d.title)}`, "", bullet("Зачем", str(d.why)), d.habitId && habitPath.has(d.habitId) ? bullet("Привычка", link(habitPath.get(d.habitId), habitTitle.get(d.habitId))) : null, d.skillId && skillPath.has(d.skillId) ? bullet("Навык", link(skillPath.get(d.skillId), skillTitle.get(d.skillId))) : null, arr(d.milestones).length ? `
## Вехи
${arr(d.milestones).map((m) => `- [${m?.done ? "x" : " "}] ${str(m?.title)}`).join(`
`)}` : null, tasks.length ? `
## Задачи
${tasks.map((x) => `- ${TASK_STATUS[x.data.status] ?? "[ ]"} ${inline(x.data.title)}${datePart(x.data.date) ? ` (${link(`Дни/${datePart(x.data.date)}`, datePart(x.data.date))})` : ""}`).join(`
`)}` : null)));
  }
  for (const [date, info] of days) {
    if (info.urges.length === 0)
      continue;
    const urges = [...info.urges].sort((a, b) => cmp(str(a.data.at), str(b.data.at)) || cmp(a.rid, b.rid));
    files.set(`Тяга/${date}.md`, note({ stride_table: "urgesLog", stride_id: date, updated: urges.map((u) => u.updated).sort().at(-1), date, count: urges.length, max_intensity: Math.max(...urges.map((u) => num(u.data.intensity) ?? 0)) }, lines(`# Тяга ${date}`, `День: ${link(`Дни/${date}`, date)}`, "", ...urges.map((u) => {
      const x = u.data;
      return lines(`## ${str(x.at).slice(11, 16) || "Эпизод"} — ${inline(x.urge)} (${num(x.intensity) ?? "?"}/10)`, bullet("Эмоция", str(x.emotion)), bullet("Что предшествовало", str(x.antecedent)), bullet("Мысль", str(x.automaticThought)), bullet("Что помогло", str(x.copingUsed)), num(x.intensityAfter) !== null ? bullet("Сила после", `${x.intensityAfter}/10`) : null);
    }))));
  }
  for (const [date, info] of [...days.entries()].sort((a, b) => cmp(a[0], b[0]))) {
    const refl = info.reflection?.data ?? null;
    const done = info.checkins.filter((c) => c.data.status === "done" || c.data.status === "mini").length;
    const all = [info.reflection, ...info.checkins, ...info.urges, ...info.tasks, ...info.sessions, ...info.thoughts, ...info.reviews].filter(Boolean);
    const checkinLines = [...info.checkins].sort((a, b) => cmp(habitTitle.get(a.data.habitId) ?? "", habitTitle.get(b.data.habitId) ?? "") || cmp(a.rid, b.rid)).map((c) => {
      const path = habitPath.get(c.data.habitId);
      const name = path ? link(path, habitTitle.get(c.data.habitId)) : "удалённая привычка";
      return `- ${name}: ${STATUS_LABEL[c.data.status] ?? str(c.data.status)}${c.data.note ? ` — ${str(c.data.note)}` : ""}`;
    });
    files.set(`Дни/${date}.md`, note({
      stride_table: "day",
      stride_id: date,
      updated: all.map((x) => x.updated).sort().at(-1),
      date,
      mood: num(refl?.mood),
      energy: num(refl?.energy),
      stress: num(refl?.stress),
      done
    }, lines(`# ${date}`, checkinLines.length ? `
## Привычки
${checkinLines.join(`
`)}` : null, refl ? `
## Рефлексия
${lines(bullet("Настроение", num(refl.mood) !== null ? `${refl.mood}/5` : ""), bullet("Энергия", num(refl.energy) !== null ? `${refl.energy}/5` : ""), bullet("Стресс", num(refl.stress) !== null ? `${refl.stress}/5` : ""), refl.note ? `
${str(refl.note)}` : null)}` : null, info.tasks.length ? `
## Задачи
${[...info.tasks].sort((a, b) => cmp(a.rid, b.rid)).map((x) => `- ${TASK_STATUS[x.data.status] ?? "[ ]"} ${inline(x.data.title)}${x.data.goalId && goalPath.has(x.data.goalId) ? ` → ${link(goalPath.get(x.data.goalId), goalTitle.get(x.data.goalId))}` : ""}`).join(`
`)}` : null, info.sessions.length ? `
## Практика
${[...info.sessions].sort((a, b) => cmp(a.rid, b.rid)).map((s) => `- ${skillPath.has(s.data.skillId) ? link(skillPath.get(s.data.skillId), skillTitle.get(s.data.skillId)) : "навык"}: ${num(s.data.minutes) ?? "?"} мин`).join(`
`)}` : null, info.urges.length ? `
## Тяга
- ${link(`Тяга/${date}`, `${info.urges.length} эпизод(а)`)}` : null, info.thoughts.length ? `
## Дневник мыслей
${info.thoughts.map((r) => `- ${link(thoughtPath.get(r.rid), str(r.data.automaticThought) || "запись")}`).join(`
`)}` : null, info.reviews.length ? `
## Разборы
${info.reviews.map((r) => `- ${link(reviewPath.get(r.rid), str(r.data.whatHappened) || "разбор")}`).join(`
`)}` : null)));
  }
  const plan = t("recoveryPlan")[0];
  if (plan) {
    const d = plan.data;
    files.set("План восстановления.md", note({ stride_table: "recoveryPlan", stride_id: plan.rid, updated: plan.updated, enabled: d.enabled === true, started: str(d.startedAt) || null }, lines("# План восстановления", "", bullet("Ценности", arr(d.values).join(", ")), bullet("Тревожные признаки", arr(d.warningSigns).join(", ")), bullet("Триггеры", arr(d.triggers).join(", ")), bullet("Барьеры", arr(d.barriers).join(", ")), bullet("Срывы", arr(d.relapses).map((x) => link(`Дни/${x}`, x)).join(", ")), arr(d.copingCards).length ? `
## Карточки помощи
${arr(d.copingCards).map((c) => `- **${str(c?.title)}** — триггер: ${str(c?.trigger)}; мысль: ${str(c?.thought)}; действие: ${str(c?.action)}`).join(`
`)}` : null)));
  }
  const formulation = t("caseFormulation")[0];
  if (formulation) {
    const d = formulation.data;
    files.set("Формулировка случая.md", note({ stride_table: "caseFormulation", stride_id: formulation.rid, updated: formulation.updated, stage: str(d.stageOfChange), pathway: str(d.pathway) || null }, lines("# Формулировка случая", "", bullet("Стадия изменений", str(d.stageOfChange)), bullet("Активные режимы", arr(d.activeModes).join(", ")), arr(d.coreBeliefs).length ? `
## Глубинные убеждения
${arr(d.coreBeliefs).map((b) => `- ${str(b?.statement)} (${num(b?.convictionPct) ?? "?"}%)${b?.reframe ? ` → ${str(b.reframe)}` : ""}`).join(`
`)}` : null, arr(d.intermediateRules).length ? `
## Промежуточные правила
${arr(d.intermediateRules).map((x) => `- ${str(x?.assumption)}${x?.alternative ? ` → ${str(x.alternative)}` : ""}`).join(`
`)}` : null)));
  }
  files.set("README.md", note({ stride_table: "readme", stride_id: "readme" }, README));
  for (const [path, content] of Object.entries(BASES))
    files.set(path, content);
  return files;
}
