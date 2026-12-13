import { createHash } from "crypto";
import { SECTION_LABEL_RU, SECTIONS } from "./persona-sections.js";
import { overusedThemes } from "./persona-themes.js";
import { safeName } from "../shared/mirror-diff.js";

const WARNING = "> Сгенерировано наставником Stride. Подтвердить или оспорить — в Stride → \xABЯ\xBB.";
const MIN_CLAIMS_PER_TAG = 2;
const STATUS_GROUPS = [["confirmed", "Подтверждено"], ["hypothesis", "Гипотезы"], ["stale", "Без основы"]];
const RELATION_LABEL = { contradicts: "противоречит", refines: "уточняет" };
const KIND_LABEL = {
  thought: "мысль",
  urge: "тяга",
  lapse: "разбор",
  session: "сессия",
  reflection: "рефлексия",
  checkin: "отметка",
  record: "запись",
  memory: "память",
  chat: "чат",
  reaction: "реакция",
  goal: "цель",
  skill: "навык",
  decision: "решение"
};

const DAY_KINDS = new Set(["thought", "urge", "lapse", "reflection", "checkin"]);
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const SECTION_COLOR = {
  values: "#f59e0b",
  helps: "#14b8a6",
  triggers: "#e11d48",
  strengths: "#6366f1",
  direction: "#0ea5e9",
  relationships: "#ec4899",
  selfImage: "#84cc16",
  approach: "#f97316"
};

const SOURCE_COLOR = "#94a3b8";
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const hashOf = (value) => createHash("sha1").update(value).digest("hex");
const yaml = (value) => JSON.stringify(value);
const datePart = (iso) => typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : "";
const localDay = (iso, tzOffsetMinutes) => {
  const ms = typeof iso === "string" ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? new Date(ms + tzOffsetMinutes * 60000).toISOString().slice(0, 10) : "";
};

const percent = (value) => `${Math.round((Number(value) || 0) * 100)}%`;
function plain(text) {
  return String(text ?? "").replace(/#/g, "＃").replace(/\[/g, "［").replace(/\]/g, "］").replace(/\|/g, "｜").replace(/\s+/g, " ").trim();
}

function quote(text) {
  return String(text ?? "").split(/\r?\n/).map((line) => `> ${plain(line)}`.trimEnd()).join(`
`);
}

const link = (path, label) => `[[${path.replace(/\.md$/, "")}|${plain(label)}]]`;
const humanDate = (date) => date ? `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}` : "Без даты";
function note(meta, body) {
  const head = Object.entries(meta).map(([key, value]) => `${key}: ${yaml(value)}`).join(`
`);
  return `---
${head}
---
${WARNING}

${body.trim()}
`;
}

function uniquePath(taken, build, key) {
  const full = hashOf(key);
  for (const size of [6, 12, 40]) {
    const path = build(full.slice(0, size));
    if (!taken.has(path)) {
      taken.add(path);
      return path;
    }
  }
  throw new Error("persona map path collision");
}

function themeResolver(themes) {
  const byId = new Map(themes.map((theme) => [theme.id, theme]));
  return (id) => {
    let current = id;
    for (let step = 0;step < 10; step += 1) {
      const next = byId.get(current)?.mergedInto;
      if (!next || next === current)
        break;
      current = next;
    }
    return byId.get(current)?.label ?? current;
  };
}

const hubPath = (section) => `Измерения/${safeName(SECTION_LABEL_RU[section])}.md`;
const claimFolder = (section) => `Утверждения/${safeName(SECTION_LABEL_RU[section])}/`;
const README = `# Карта личности

Эту папку пишет наставник Stride. Здесь то, что он понял о тебе из дневника, записей тяги, разборов и разговоров.

- **Разделы** — восемь заметок в \xABИзмерения\xBB: от \xABЧто для меня важно\xBB до \xABКак со мной работать\xBB.
- **Утверждения** — отдельные выводы. У каждого есть источники: короткие фрагменты твоих записей с датой.
- **Теги** — темы, которые встречаются хотя бы в двух выводах. В графе они связывают разные разделы по смыслу.
- **Статус и уверенность** — в свойствах заметки. \xABГипотеза\xBB — пока догадка; \xABподтверждено\xBB — подтвердил ты или повторилось в разные дни; \xABбез основы\xBB — записи, на которых держался вывод, удалены.

Правки здесь перезаписываются. Подтвердить, оспорить или уточнить вывод — в Stride → \xABЯ\xBB.

## Разделы
${SECTIONS.map((section) => `- ${link(hubPath(section), SECTION_LABEL_RU[section])}`).join(`
`)}
`;

const base = (name, filters, extra = "") => `filters:
  and:
    - file.inFolder("Утверждения")
${filters.map((filter) => `    - ${filter}
`).join("")}views:
  - type: table
    name: ${name}
    order:
      - file.name
      - раздел
      - status
      - confidence
      - sources
      - last_seen
${extra}`;

const BY_CONFIDENCE = `    sort:
      - property: confidence
        direction: DESC
`;

const BASES = {
  "Базы/Гипотезы.base": base("Гипотезы", ['status == "hypothesis"'], BY_CONFIDENCE),
  "Базы/Подтверждённое.base": base("Подтверждённое", ['status == "confirmed"'], BY_CONFIDENCE),
  "Базы/Темы.base": base("Темы", [], `    groupBy: tags
`)
};

const DECISIONS_BASE = `filters:
  and:
    - file.inFolder("Решения")
views:
  - type: table
    name: Решения
    order:
      - file.name
      - status
      - chosen
      - review_date
      - review_days
    sort:
      - property: created_at
        direction: DESC
`;

const DECISION_STATUS_RU = { open: "открыто", reviewed: "проверено", archived: "архив" };
export function buildPersonaMap({ claims, evidence, themes = [], decisions = [], weeklyBriefs = [], tzOffsetMinutes = 0 }) {
  const visible = claims.filter((claim) => claim.status !== "rejected" && SECTIONS.includes(claim.dimension)).sort((a, b) => cmp(a.id, b.id));
  const resolveTheme = themeResolver(themes);
  const themesOf = new Map(visible.map((claim) => [claim.id, [...new Set((claim.themes ?? []).map(resolveTheme))].sort()]));
  const counts = new Map;
  for (const list of themesOf.values())
    for (const theme of list)
      counts.set(theme, (counts.get(theme) ?? 0) + 1);
  const overused = new Set(overusedThemes(visible.map((claim) => ({ themes: themesOf.get(claim.id) }))));
  const tags = new Set([...counts].filter(([theme, n]) => n >= MIN_CLAIMS_PER_TAG && !overused.has(theme)).map(([theme]) => theme));
  const tagsFor = (list) => [...new Set(list)].filter((theme) => tags.has(theme)).sort();
  const files = new Map;
  const taken = new Set;
  const sources = new Map;
  const liveEvidence = new Map(visible.map((claim) => [
    claim.id,
    (evidence[claim.id] ?? []).filter((item) => item.alive !== false).sort((a, b) => cmp(a.at ?? "", b.at ?? "") || cmp(a.id, b.id))
  ]));
  for (const item of [...liveEvidence.values()].flat().sort((a, b) => cmp(a.id, b.id))) {
    if (sources.has(item.id))
      continue;
    const date = localDay(item.at, tzOffsetMinutes);
    const kind = KIND_LABEL[item.kind] ?? "запись";
    const path = uniquePath(taken, (h) => `Источники/${date || "без даты"} ${kind} (${h}).md`, item.id);
    const title = `${humanDate(date)}, ${kind}`;
    const meta = { kind, date: date || null };
    if (date && DAY_KINDS.has(item.kind))
      meta.stride = `/?${new URLSearchParams({ vault: "stride", file: `Дни/${date}.md` })}`;
    meta.generated = true;
    meta.tags = tagsFor(item.themes ?? []);
    sources.set(item.id, { path, title });
    files.set(path, note(meta, `# ${title}

${quote(item.excerpt)}`));
  }
  const claimPath = new Map;
  for (const claim of visible) {
    const name = safeName(claim.shortTitle || claim.statement.split(" ").slice(0, 6).join(" "));
    claimPath.set(claim.id, uniquePath(taken, (h) => `${claimFolder(claim.dimension)}${name} (${h}).md`, claim.id));
  }
  const titleOf = (claim) => claim.statement;
  for (const claim of visible) {
    const section = claim.dimension;
    const live = liveEvidence.get(claim.id);
    const relations = (claim.relations ?? []).filter((relation) => RELATION_LABEL[relation.type] && claimPath.has(relation.id)).map((relation) => `- ${RELATION_LABEL[relation.type]}: ${link(claimPath.get(relation.id), titleOf(visible.find((c) => c.id === relation.id)))}`);
    const body = [
      `# ${plain(claim.statement)}`,
      `Раздел: ${link(hubPath(section), SECTION_LABEL_RU[section])}`,
      `## Откуда
${live.length ? live.map((item) => `- ${link(sources.get(item.id).path, sources.get(item.id).title)}`).join(`
`) : "Записей, на которых держался вывод, больше нет."}`,
      relations.length ? `## Связи
${relations.join(`
`)}` : ""
    ].filter(Boolean).join(`

`);
    files.set(claimPath.get(claim.id), note({
      claim_id: claim.id,
      dimension: section,
      \u{440}\u{430}\u{437}\u{434}\u{435}\u{43b}: SECTION_LABEL_RU[section],
      status: claim.status,
      confidence: Math.round((Number(claim.confidence) || 0) * 100) / 100,
      sources: live.length,
      decided_by: claim.decidedBy ?? null,
      first_seen: datePart(claim.firstSeen) || null,
      last_seen: datePart(claim.lastSeen) || null,
      generated: true,
      tags: tagsFor(themesOf.get(claim.id))
    }, body));
  }
  for (const section of SECTIONS) {
    const own = visible.filter((claim) => claim.dimension === section);
    const groups = STATUS_GROUPS.map(([status, label]) => {
      const list = own.filter((claim) => claim.status === status).sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0) || cmp(a.id, b.id)).map((claim) => `- ${link(claimPath.get(claim.id), titleOf(claim))} — ${percent(claim.confidence)}`);
      return list.length ? `## ${label}
${list.join(`
`)}` : "";
    }).filter(Boolean);
    files.set(hubPath(section), note({ dimension: section, claims: own.length, generated: true }, `# ${SECTION_LABEL_RU[section]}

${groups.length ? groups.join(`

`) : "Пока пусто."}`));
  }
  const extraLinks = [];
  if (Array.isArray(decisions) && decisions.length > 0) {
    for (const d of decisions) {
      const createdDate = new Date((Number(d.createdAt) || 0) + tzOffsetMinutes * 60000).toISOString().slice(0, 10);
      const reviewDate = new Date((Number(d.reviewAt) || 0) + tzOffsetMinutes * 60000).toISOString().slice(0, 10);
      const short = safeName(d.title.split(" ").slice(0, 5).join(" ")) || "решение";
      const dPath = uniquePath(taken, (h) => `Решения/${createdDate} ${short} (${h}).md`, `dec:${d.id}`);
      const bodyParts = [
        `# ${plain(d.title)}`,
        `**Выбор:** ${plain(d.chosenOption)}`,
        Array.isArray(d.alternatives) && d.alternatives.length ? `## Альтернативы
${d.alternatives.map((a) => `- ${plain(a)}`).join(`
`)}` : "",
        d.premortemRisk ? `## Pre-mortem (главный риск)
${plain(d.premortemRisk)}` : "",
        d.expectedOutcome ? `## Ожидаемый результат
${plain(d.expectedOutcome)}` : "",
        d.outcomeNote ? `## Итог проверки
${plain(d.outcomeNote)}` : ""
      ].filter(Boolean);
      files.set(dPath, note({
        type: "decision",
        status: DECISION_STATUS_RU[d.status] ?? d.status,
        chosen: plain(d.chosenOption),
        review_days: Number(d.reviewDays) || 14,
        review_date: reviewDate,
        created_at: createdDate,
        generated: true
      }, bodyParts.join(`

`)));
    }
    files.set("Базы/Решения.base", DECISIONS_BASE);
    extraLinks.push(`- [[Базы/Решения.base|Дневник решений (${decisions.length})]]`);
  }
  if (Array.isArray(weeklyBriefs) && weeklyBriefs.length > 0) {
    for (const wb of weeklyBriefs) {
      const wName = safeName(wb.weekKey) || "неделя";
      const wPath = `Обзоры/${wName}.md`;
      const m = wb.metrics && typeof wb.metrics === "object" ? wb.metrics : {};
      const metricLines = [
        typeof m.habitsDone === "number" ? `- Привычки: ${m.habitsDone} (мини: ${Number(m.habitsMini) || 0})` : "",
        typeof m.tasksCompleted === "number" ? `- Задачи: выполнено ${m.tasksCompleted}, отложено ${Number(m.tasksOverdue) || 0}` : "",
        typeof m.avgEnergy === "number" ? `- Средняя энергия: ${m.avgEnergy}/5` : ""
      ].filter(Boolean);
      const bodyParts = [
        `# ${plain(wb.headline)}`,
        plain(wb.synthesis),
        `## Главный рычаг
${plain(wb.mainLever)}`,
        `## Вопрос недели
${plain(wb.strategicQuestion)}`,
        metricLines.length ? `## Метрики недели
${metricLines.join(`
`)}` : ""
      ].filter(Boolean);
      files.set(wPath, note({
        type: "weekly_brief",
        week: wb.weekKey,
        created_at: new Date((Number(wb.createdAt) || 0) + tzOffsetMinutes * 60000).toISOString().slice(0, 10),
        generated: true
      }, bodyParts.join(`

`)));
    }
    const latest = weeklyBriefs[0];
    extraLinks.push(`- ${link(`Обзоры/${safeName(latest.weekKey) || "неделя"}.md`, `Обзор недели ${latest.weekKey}`)}`);
  }
  const readmeBody = extraLinks.length > 0 ? `${README}
## Советник и решения
${extraLinks.join(`
`)}
` : README;
  files.set("README.md", note({ generated: true }, readmeBody));
  for (const [path, content] of Object.entries(BASES))
    files.set(path, content);
  const colorGroups = [
    ...SECTIONS.flatMap((section) => [
      { query: `path:${claimFolder(section)}`, color: SECTION_COLOR[section] },
      { query: `path:${hubPath(section)}`, color: SECTION_COLOR[section] }
    ]),
    { query: "path:Источники/", color: SOURCE_COLOR }
  ];
  return { files: new Map([...files].sort((a, b) => cmp(a[0], b[0]))), colorGroups };
}
