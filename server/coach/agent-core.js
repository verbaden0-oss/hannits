import { createHash, randomUUID } from "crypto";
import { ru } from "../../src/content/ru.ts";
import { sectionFor } from "./persona-sections.js";
import { checkLimits } from "./limits.js";
import { scrub } from "./scrub.js";
import { validateAiProposals } from "../../src/engine/coach/bridges/validate.ts";
import { normalizeValidationText, validateCoachText } from "../../src/engine/coach/validate.ts";
import { isCoachContextPath, isCompiledWikiPath, WIKI_VAULT_ID } from "../shared/vault-guard.js";
import { selectPersonaForAgent } from "./persona-chat.js";
import {
  computeNotBefore,
  LOOP_TTL_MS,
  validateFollowUp,
  effectiveLoopExpiry,
  normalizeLoopQuestion
} from "./open-loop.js";
import { maybeRunWeeklyBrief } from "./weekly-brief.js";

const ACTION_TTL_MS = 18 * 3600000;
const DEFAULT_TZ_OFFSET_MIN = 180;
const MAX_STRESS = 5;
const SURFACE_KINDS = new Set(["focus", "gentle_support", "silence_welcome", "instrument", "quiet"]);
const AGENT_CORE_SYSTEM_PROMPT = `Ты — фоновое ядро персонального ИИ-советника и наставника в приложении Stride (цели, навыки, привычки, задачи, напоминания, КПТ и личные заметки).
Твоя роль — не просто оценивать день, а проактивно помогать пользователю: замечать реальные потребности по контексту и либо создавать/подготавливать нужные сущности (навыки, напоминания, привычки, цели, карточки, план опоры), либо уточнять недостающую деталь и выставлять инструменты на экран «Сегодня».

На вход получаешь JSON-дайджест (digest): привычки (habits), просроченные/текущие задачи (tasks с id, time, remind), цели (goals), навыки (skills), тяга/срывы/мысли за 7 дней, пауза в активности (silenceDays), открытая петля (openLoop), недавние исходы твоих предложений (recentActions), карта личности (persona с приоритетом разделов approach, values, strengths, direction) и свежие заметки из Obsidian (notes).

Строгие правила:
1. Никакого стыда, упрёков, морализаторства и диагнозов. Обращение на «ты», живой русский язык без markdown и эмодзи. Калибруй формулировки и фокус под карту личности (persona — особенно «approach», «values» и «strengths»), но в тяжёлый день приоритет — бережность.
2. Используй ТОЛЬКО числа, факты и id, которые есть в digest. Не выдумывай несуществующие id и не предлагай дубликаты уже существующих привычек, навыков или задач.
3. Если afterLapse === true: ТОЛЬКО surface.kind = "gentle_support", newLoop = null, autoApply = false, без давления и сложных действий.
4. Если silenceDays >= 3 и !afterLapse: surface.kind = "silence_welcome" — тёплое короткое возвращение без упрёка за паузу.
5. Инструменты (instruments, 0..2 шт.) — готовые действия интерфейса строго в формате:
   - create_skill: {"domain":"path","title":"...","ctaLabel":"Создать навык","action":{"kind":"create_skill","skillKind":"skill"|"hobby","title":"...","goal":"...","startLevel":1,"minutesPerSession":15,"days":[1,3,5],"stageWeeks":3,"goalId":null,"cards":[{"front":"...","back":"..."}]}}
   - add_skill_cards: {"domain":"path","title":"...","ctaLabel":"Добавить карточки","action":{"kind":"add_skill_cards","skillId":"<id из skills>","cards":[{"front":"...","back":"..."}]}}
   - update_skill: {"domain":"path","title":"...","ctaLabel":"Обновить навык","action":{"kind":"update_skill","skillId":"<id из skills>","patch":{"title":"...","goal":"...","days":[1,3,5],"minutesPerSession":15,"stageWeeks":3}}}
   - create_task (для задач И напоминаний — для напоминания ставь точное "time":"HH:MM" и "remind":true!): {"domain":"plan","title":"...","ctaLabel":"Добавить напоминание","action":{"kind":"create_task","title":"...","date":"YYYY-MM-DD","time":"HH:MM"|null,"durationMin":15,"priority":2,"goalId":null,"skillId":null,"practiceKey":null,"remind":true}}
   - create_habit: {"domain":"today","title":"...","ctaLabel":"Создать привычку","action":{"kind":"create_habit","title":"...","mini":"...","full":"...","anchor":null,"fallback":null,"time":"HH:MM"|null,"goalId":null}}
   - update_habit: {"domain":"today","title":"...","ctaLabel":"Обновить привычку","action":{"kind":"update_habit","habitId":"<id из habits>","patch":{"time":"HH:MM","anchor":"...","fallback":"..."}}}
   - create_goal_plan: {"domain":"path","title":"...","ctaLabel":"Создать цель","action":{"kind":"create_goal_plan","title":"...","why":"..."|null,"targetDate":"YYYY-MM-DD"|null,"milestones":["..."],"tasks":[{"title":"...","date":"YYYY-MM-DD"|null,"time":"HH:MM"|null,"durationMin":15,"priority":2}]}}
   - link_goal: {"domain":"path","title":"...","ctaLabel":"Связать с целью","action":{"kind":"link_goal","goalId":"<id из goals>","habitId":"<id>"|null,"skillId":"<id>"|null}}
   - create_coping_card: {"domain":"recovery","title":"...","ctaLabel":"Сохранить карту","action":{"kind":"create_coping_card","title":"...","trigger":"...","thought":"...","action":"..."}}
   - add_recovery_item: {"domain":"recovery","title":"...","ctaLabel":"Добавить в опору","action":{"kind":"add_recovery_item","field":"values"|"barriers"|"triggers"|"warningSigns","text":"..."}}
   - reschedule_tasks: {"domain":"plan","title":"...","ctaLabel":"Перенести на сегодня","action":{"kind":"reschedule_tasks","taskIds":["..."],"targetDate":"YYYY-MM-DD","guiltFree":true}}
   - split_task: {"domain":"plan","title":"...","ctaLabel":"Разбить шаг","action":{"kind":"split_task","taskId":"...","steps":[{"title":"...","date":"YYYY-MM-DD","durationMin":10},{"title":"...","date":"YYYY-MM-DD","durationMin":10}]}}
   - mark_mini: {"domain":"today","title":"...","ctaLabel":"Отметить мини","action":{"kind":"mark_mini","habitIds":["..."]}}
   - navigate: {"domain":"recovery"|"today"|"plan"|"path","title":"...","ctaLabel":"Открыть","action":{"kind":"navigate","to":"/recovery?open=thought"|"/recovery?open=urge"|"/plan"|"/path"|"/today"}}
6. autoApply можно ставить true если !afterLapse и по контексту (заметки, мысли, тяги, цели, ритм дня) очевидна конкретная, безопасная и не дублирующая потребность — тогда instruments[0] применится автоматически (с возможностью отмены пользователем): напоминание (create_task с time и remind:true), создание навыка (create_skill), привычки (create_habit), цели (create_goal_plan), копинг-карты (create_coping_card), карточек навыка (add_skill_cards), пункта опоры (add_recovery_item), обновление привычки/навыка/связи или мягкий перенос при overload === true (reschedule_tasks). Если не хватает важной детали (например, удобного времени для напоминания или графика/цели для навыка), ставь autoApply: false и либо задай короткий уточняющий вопрос через newLoop (при openLoop === null), либо предложи вариант кнопкой в instruments.
7. newLoop ставь ТОЛЬКО если openLoop === null и есть конкретная незавершённая тема или намерение на будущее, либо нужно уточнить 1 деталь перед созданием навыка, напоминания, привычки или цели; иначе null.
8. Если ничего срочного или важного нет, можно вернуть surface.kind = "quiet".

Ответь СТРОГО валидным JSON:
{
  "situationSummary": "1-2 коротких предложения о текущем состоянии и фокусе для памяти агента (до 240 симв)",
  "surface": {
    "kind": "focus" | "gentle_support" | "silence_welcome" | "instrument" | "quiet",
    "headline": "Короткий заголовок до 60 симв",
    "body": "1-2 короткие фразы до 150 симв, без markdown",
    "ctaLabel": "Короткая кнопка до 28 симв",
    "chatPrompt": "Стартовый вопрос в чат если не выбран инструмент, либо null",
    "primaryActionIndex": 0 | 1 | null
  },
  "instruments": [],
  "autoApply": false,
  "newLoop": null | {"question": "Короткий вопрос до 115 симв", "when": "tonight" | "tomorrow" | "later"}
}`;

function localWallClock(nowMs, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN) {
  const offsetMs = (Number.isFinite(tzOffsetMinutes) ? tzOffsetMinutes : DEFAULT_TZ_OFFSET_MIN) * 60000;
  const d = new Date(nowMs + offsetMs);
  const date = d.toISOString().slice(0, 10);
  const hour = d.getUTCHours();
  const slot = hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 18 ? "day" : hour >= 18 && hour < 23 ? "evening" : "night";
  return { date, hour, slot };
}

function daysBetweenDates(fromDate, toDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate))
    return null;
  const a = Date.parse(`${fromDate}T00:00:00Z`);
  const b = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b))
    return null;
  return Math.round((b - a) / 86400000);
}

function cleanStr(value, maxLen = 140) {
  if (typeof value !== "string")
    return "";
  return scrub(value).replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function stripFrontmatter(markdown) {
  if (typeof markdown !== "string")
    return "";
  const trimmed = markdown.trim();
  if (trimmed.startsWith("---")) {
    const end = trimmed.indexOf(`
---`, 3);
    if (end !== -1)
      return trimmed.slice(end + 4).trim();
  }
  return trimmed;
}

export async function readRecentObsidianNotes({
  obsidian,
  notesVaults = null,
  maxNotes = 3,
  maxCharsPerNote = 1200,
  timeoutMs = 4000
}) {
  if (!obsidian || typeof obsidian.listVaults !== "function" || typeof obsidian.getIndex !== "function" || typeof obsidian.readFile !== "function") {
    return [];
  }
  let timer = null;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  const race = (p) => Promise.race([p, deadline]);
  try {
    let vaultIds;
    if (Array.isArray(notesVaults) && notesVaults.length > 0) {
      vaultIds = notesVaults.filter((v) => typeof v === "string" && v.trim().length > 0);
    } else {
      const list = await race(obsidian.listVaults());
      if (!Array.isArray(list))
        return [];
      vaultIds = list.filter((v) => {
        if (!v || v.mirror)
          return false;
        const id = String(v.id ?? "").toLowerCase();
        const name = String(v.name ?? "").toLowerCase();
        return id !== "stride" && name !== "stride" && id !== "личность" && name !== "личность";
      }).map((v) => v.id);
    }
    const candidates = [];
    let wikiMap = null;
    for (const vault of vaultIds) {
      try {
        const index = await race(obsidian.getIndex(vault));
        if (!Array.isArray(index))
          continue;
        for (const item of index) {
          if (!item || typeof item.path !== "string" || !isCoachContextPath(vault, item.path))
            continue;
          if (item.ext && item.ext !== ".md" && !item.path.toLowerCase().endsWith(".md"))
            continue;
          if (isCompiledWikiPath(vault, item.path))
            continue;
          const entry = {
            vault,
            path: item.path,
            title: typeof item.title === "string" ? item.title : item.path,
            mtime: typeof item.mtime === "number" ? item.mtime : 0
          };
          if (vault === WIKI_VAULT_ID && item.path === "index.md")
            wikiMap = { ...entry, title: "Карта знаний" };
          else
            candidates.push(entry);
        }
      } catch {}
    }
    candidates.sort((a, b) => b.mtime - a.mtime);
    const picked = [...candidates.slice(0, maxNotes), ...wikiMap ? [wikiMap] : []];
    const out = [];
    for (const entry of picked) {
      try {
        const file = await race(obsidian.readFile(entry.vault, entry.path));
        if (!file || typeof file.content !== "string")
          continue;
        const body = stripFrontmatter(file.content);
        const excerpt = scrub(body).replace(/\s+/g, " ").trim().slice(0, maxCharsPerNote);
        if (!excerpt)
          continue;
        out.push({
          vault: entry.vault,
          path: entry.path,
          title: cleanStr(entry.title, 80),
          mtime: entry.mtime,
          excerpt
        });
      } catch {}
    }
    return out;
  } catch {
    return [];
  } finally {
    if (timer)
      clearTimeout(timer);
  }
}

const newestFirst = (items) => [...items].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
function buildWorldDigest(records, { notes = [], persona = [], openLoop = null, recentActions = [], nowMs, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN } = {}) {
  const { date, hour, slot } = localWallClock(nowMs, tzOffsetMinutes);
  const habits = [];
  const checkins = [];
  const tasks = [];
  const goals = [];
  const skills = [];
  const sessions = [];
  const reflections = [];
  const urges = [];
  const lapses = [];
  const thoughts = [];
  const openExperiments = [];
  let recoveryPlan = null;
  let latestActivityDate = "";
  const touchActivity = (d) => {
    if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)) {
      const day = d.slice(0, 10);
      if (day <= date && day > latestActivityDate)
        latestActivityDate = day;
    }
  };
  for (const row of Array.isArray(records) ? records : []) {
    if (!row || row.deleted || typeof row.rid !== "string" || !row.data || typeof row.data !== "object")
      continue;
    const { tbl, rid, data } = row;
    if (tbl === "habits" && !data.archived) {
      habits.push({
        id: rid,
        title: cleanStr(data.title, 60),
        mini: cleanStr(data.mini, 70),
        days: Array.isArray(data.days) ? data.days : [],
        weeklyTarget: typeof data.weeklyTarget === "number" ? data.weeklyTarget : undefined,
        maxLevel: Array.isArray(data.progression) ? Math.max(0, data.progression.length - 1) : 0
      });
    } else if (tbl === "checkins") {
      if (typeof data.date === "string") {
        checkins.push({ habitId: data.habitId, date: data.date, status: data.status });
        if (data.status === "done" || data.status === "mini")
          touchActivity(data.date);
      }
    } else if (tbl === "tasks") {
      if (data.status === "open") {
        tasks.push({
          id: rid,
          title: cleanStr(data.title, 70),
          date: typeof data.date === "string" ? data.date : null,
          time: typeof data.time === "string" ? data.time : null,
          remind: Boolean(data.remind || data.time),
          postponedCount: typeof data.postponedCount === "number" ? data.postponedCount : 0,
          priority: typeof data.priority === "number" ? data.priority : 2
        });
      } else if (data.status === "done") {
        touchActivity(data.completedAt || data.date);
      }
    } else if (tbl === "goals" && data.status === "active") {
      goals.push({ id: rid, title: cleanStr(data.title, 70), targetDate: typeof data.targetDate === "string" ? data.targetDate : null });
    } else if (tbl === "skills") {
      skills.push({
        id: rid,
        title: cleanStr(data.title, 60),
        stagesCount: Array.isArray(data.stages) ? data.stages.length : 0,
        currentStage: typeof data.currentStage === "number" ? data.currentStage : 0
      });
    } else if (tbl === "sessions") {
      if (typeof data.date === "string") {
        sessions.push({ date: data.date, minutes: Number(data.minutes) || 0 });
        touchActivity(data.date);
      }
    } else if (tbl === "reflections") {
      if (typeof data.date === "string") {
        reflections.push({
          date: data.date,
          mood: typeof data.mood === "number" ? data.mood : null,
          stress: typeof data.stress === "number" ? data.stress : null
        });
        touchActivity(data.date);
      }
    } else if (tbl === "recoveryPlan") {
      recoveryPlan = data;
    } else if (tbl === "urgesLog") {
      const diff = daysBetweenDates(data.date, date);
      if (diff !== null && diff >= 0 && diff <= 7) {
        urges.push({ date: data.date, intensity: Number(data.intensity) || 0, urge: cleanStr(data.urge, 80) });
      }
      touchActivity(data.date);
    } else if (tbl === "lapseReviews") {
      const diff = daysBetweenDates(data.date, date);
      if (diff !== null && diff >= 0 && diff <= 7) {
        lapses.push({ date: data.date, whatHelped: cleanStr(data.whatHelped, 80) });
      }
      touchActivity(data.date);
    } else if (tbl === "thoughtRecords") {
      const diff = daysBetweenDates(data.date, date);
      if (diff !== null && diff >= 0 && diff <= 7) {
        thoughts.push({ date: data.date, situation: cleanStr(data.situation, 80), thought: cleanStr(data.automaticThought, 100) });
      }
      touchActivity(data.date);
    } else if (tbl === "therapySessions") {
      for (const exp of Array.isArray(data.experiments) ? data.experiments : []) {
        if (exp && exp.status === "open" && typeof exp.id === "string" && typeof exp.action === "string") {
          openExperiments.push({
            id: exp.id,
            action: cleanStr(exp.action, 90),
            hypothesis: cleanStr(exp.hypothesis, 90),
            createdAt: typeof exp.createdAt === "string" ? exp.createdAt : date
          });
        }
      }
    }
  }
  const relapseDates = [
    ...Array.isArray(recoveryPlan?.relapses) ? recoveryPlan.relapses : [],
    ...lapses.map((l) => l.date)
  ];
  const afterLapse = relapseDates.some((d) => {
    const diff = daysBetweenDates(d, date);
    return diff !== null && diff >= 0 && diff <= 2;
  });
  const doneTodayIds = new Set(checkins.filter((c) => c.date === date && (c.status === "done" || c.status === "mini")).map((c) => c.habitId));
  const overdueTasks = tasks.filter((t) => t.date && t.date < date);
  const todayTasks = tasks.filter((t) => t.date === date);
  const latestReflection = reflections.sort((a, b) => a.date < b.date ? 1 : -1)[0] ?? null;
  const reflectionAge = latestReflection ? daysBetweenDates(latestReflection.date, date) : null;
  const stressedNow = reflectionAge !== null && reflectionAge >= 0 && reflectionAge <= 1 && (latestReflection.stress ?? 0) >= MAX_STRESS;
  const overload = overdueTasks.length >= 3 || stressedNow;
  const silenceDays = latestActivityDate ? Math.max(0, daysBetweenDates(latestActivityDate, date) ?? 0) : null;
  const copingCards = Array.isArray(recoveryPlan?.copingCards) ? recoveryPlan.copingCards : [];
  const copingCardIds = new Set(copingCards.map((c) => typeof c?.id === "string" ? c.id : "").filter(Boolean));
  const actionSnapshot = {
    now: { date, hour },
    habits: habits.map((h) => ({ id: h.id, title: h.title, weeklyTarget: h.weeklyTarget, maxLevel: h.maxLevel })),
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, status: "open", date: t.date })),
    goals: goals.map((g) => ({ id: g.id, title: g.title })),
    skills: skills.map((s) => ({ id: s.id, title: s.title, stagesCount: s.stagesCount })),
    recoveryEnabled: Boolean(recoveryPlan?.enabled),
    recoveryPlan: { copingCards }
  };
  const allowedNums = new Set([1, 2, 3, 4, 5, 7, 10, 15, 20, 30]);
  for (const n of [habits.length, doneTodayIds.size, overdueTasks.length, todayTasks.length, goals.length, urges.length, thoughts.length, silenceDays ?? 0]) {
    if (Number.isInteger(n) && n >= 0)
      allowedNums.add(n);
  }
  const digest = {
    today: date,
    hour,
    slot,
    afterLapse,
    overload,
    silenceDays,
    habits: habits.slice(0, 12).map((h) => ({ id: h.id, title: h.title, doneToday: doneTodayIds.has(h.id) })),
    overdueTasks: overdueTasks.slice(0, 8).map((t) => ({ id: t.id, title: t.title, date: t.date, postponedCount: t.postponedCount })),
    todayTasks: todayTasks.slice(0, 8).map((t) => ({ id: t.id, title: t.title, time: t.time, remind: t.remind })),
    goals: goals.slice(0, 5),
    skills: skills.slice(0, 8),
    recoveryEnabled: Boolean(recoveryPlan?.enabled),
    copingCardsCount: copingCards.length,
    recentUrges: newestFirst(urges).slice(0, 4),
    recentThoughts: newestFirst(thoughts).slice(0, 3),
    openExperiments: openExperiments.slice(0, 4),
    openLoop: openLoop ? { id: openLoop.id, question: openLoop.question, source: openLoop.source, status: openLoop.status } : null,
    recentActions: recentActions.slice(0, 6).map((a) => ({ kind: a.kind, title: a.title, status: a.status })),
    persona: selectPersonaForAgent(persona, 10).map((c) => ({
      dimension: c.dimension,
      section: sectionFor(c.dimension) ?? c.dimension,
      status: c.status ?? "confirmed",
      statement: c.statement
    })),
    notes: notes.slice(0, 4).map((n) => ({ vault: n.vault, path: n.path, title: n.title, mtime: n.mtime, excerpt: n.excerpt }))
  };
  return { digest, actionSnapshot, copingCardIds, allowedNums, openExperiments };
}

function hashWorldDigest(digest) {
  const stable = {
    today: digest.today,
    slot: digest.slot,
    afterLapse: digest.afterLapse,
    overload: digest.overload,
    silenceDays: digest.silenceDays,
    habits: digest.habits.map((h) => [h.id, h.doneToday]),
    overdue: digest.overdueTasks.map((t) => t.id),
    todayTasks: digest.todayTasks.map((t) => t.id),
    skills: (digest.skills || []).map((s) => [s.id, s.currentStage]),
    urges: digest.recentUrges.length,
    thoughts: digest.recentThoughts.length,
    openExperiments: digest.openExperiments.map((e) => e.id),
    openLoop: digest.openLoop ? [digest.openLoop.id, digest.openLoop.status] : null,
    recentActions: digest.recentActions.filter((a) => a.status !== "pending").map((a) => [a.kind, a.status]),
    notes: digest.notes.map((n) => [n.path, n.mtime])
  };
  return createHash("sha256").update(JSON.stringify(stable)).digest("hex");
}

function syncExperimentLoops(db, userId, openExperiments, recentLoops, nowMs, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN) {
  const openLoop = db.getOpenLoop(userId);
  const openIds = new Set(openExperiments.map((e) => e.id));
  if (openLoop && openLoop.source === "experiment" && openLoop.experimentId && !openIds.has(openLoop.experimentId)) {
    db.closeAgentLoop(userId, openLoop.id, "answered", nowMs);
  }
  const currentOpen = db.getOpenLoop(userId);
  if (currentOpen || openExperiments.length === 0)
    return;
  const seenExpIds = new Set(recentLoops.map((l) => l.experimentId).filter(Boolean));
  const candidate = openExperiments.find((e) => !seenExpIds.has(e.id));
  if (!candidate)
    return;
  const shortAction = candidate.action.slice(0, 68).replace(/[.!?]+$/, "");
  const question = `Удалось проверить эксперимент \xAB${shortAction}\xBB? Что заметил?`.slice(0, 120);
  db.upsertAgentLoop(userId, {
    id: `exp:${candidate.id}:${randomUUID().slice(0, 6)}`,
    question,
    source: "experiment",
    experimentId: candidate.id,
    whenKind: "tomorrow",
    notBefore: computeNotBefore("tomorrow", nowMs, tzOffsetMinutes),
    firstShownAt: null,
    expiresAt: nowMs + LOOP_TTL_MS,
    status: "open",
    private: true,
    createdAt: nowMs,
    closedAt: null
  });
}

function syncDecisionLoops(db, userId, nowMs) {
  if (!db || typeof db.listDueDecisions !== "function" || typeof db.attachDecisionLoop !== "function")
    return null;
  if (db.getOpenLoop(userId))
    return null;
  const due = db.listDueDecisions(userId, nowMs);
  if (!due.length)
    return null;
  const d = due[0];
  const shortTitle = cleanStr(d.title, 64).replace(/[.!?]+$/, "");
  const days = Number(d.reviewDays) || 14;
  const question = `${days} дн. назад ты решил \xAB${shortTitle}\xBB. Как вышло на деле?`.slice(0, 120);
  const loopId = `dec:${d.id}`;
  db.upsertAgentLoop(userId, {
    id: loopId,
    question,
    source: "decision",
    experimentId: null,
    whenKind: "later",
    notBefore: nowMs,
    firstShownAt: null,
    expiresAt: nowMs + LOOP_TTL_MS,
    status: "open",
    private: true,
    createdAt: nowMs,
    closedAt: null
  });
  db.attachDecisionLoop(userId, d.id, loopId, nowMs);
  return loopId;
}

function validateAgentDecision(raw, { digest, actionSnapshot, copingCardIds, allowedNums, banned, nowMs, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN }) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return null;
  const clean = (text) => {
    const normalized = normalizeValidationText(text);
    return !banned.some((phrase) => normalized.includes(normalizeValidationText(phrase)));
  };
  const summaryText = cleanStr(raw.situationSummary, 260);
  const situationSummary = clean(summaryText) ? summaryText : "";
  const rawSurface = raw.surface && typeof raw.surface === "object" ? raw.surface : null;
  if (!rawSurface)
    return null;
  let kind = typeof rawSurface.kind === "string" && SURFACE_KINDS.has(rawSurface.kind) ? rawSurface.kind : "focus";
  if (digest.afterLapse)
    kind = "gentle_support";
  const headline = cleanStr(rawSurface.headline, 72);
  const bodyRaw = cleanStr(rawSurface.body, 160);
  const ctaText = cleanStr(rawSurface.ctaLabel, 32);
  const ctaLabel = ctaText && clean(ctaText) ? ctaText : "Обсудить";
  const promptText = cleanStr(rawSurface.chatPrompt, 180);
  const chatPrompt = promptText && clean(promptText) ? promptText : null;
  if (kind !== "quiet") {
    if (!headline || !bodyRaw || !clean(headline) || headline.includes("[скрыто]") || bodyRaw.includes("[скрыто]"))
      return null;
    const bodyCheck = validateCoachText(bodyRaw, {
      maxChars: 160,
      maxSentences: 2,
      allowedNumbers: allowedNums,
      bannedWords: banned,
      minCyrillicRatio: 0.65
    });
    if (!bodyCheck.ok)
      return null;
  }
  const proposals = digest.afterLapse ? [] : validateAiProposals(raw.instruments, actionSnapshot, banned, { copingCardIds }).slice(0, 2);
  const AUTO_APPLY_KINDS = new Set(["reschedule_tasks", "create_task", "create_skill", "create_habit", "create_goal_plan", "create_coping_card", "add_skill_cards", "add_recovery_item", "update_habit", "update_skill", "link_goal"]);
  const canAutoApply = !digest.afterLapse && raw.autoApply === true && proposals.length > 0 && (proposals[0].action.kind === "reschedule_tasks" ? digest.overload === true : AUTO_APPLY_KINDS.has(proposals[0].action.kind));
  const instruments = proposals.map((p, index) => ({
    id: `act:${randomUUID().slice(0, 10)}`,
    kind: p.action.kind,
    domain: p.domain,
    title: p.title,
    ctaLabel: p.ctaLabel,
    reason: situationSummary.slice(0, 120),
    action: p.action,
    mode: index === 0 && canAutoApply ? "auto_apply" : "suggested",
    status: "pending",
    createdAt: nowMs,
    resolvedAt: null,
    expiresAt: nowMs + ACTION_TTL_MS
  }));
  const primaryIdx = typeof rawSurface.primaryActionIndex === "number" && Number.isInteger(rawSurface.primaryActionIndex) && rawSurface.primaryActionIndex >= 0 && rawSurface.primaryActionIndex < instruments.length ? rawSurface.primaryActionIndex : null;
  const newLoop = !digest.afterLapse && !digest.openLoop && raw.newLoop ? validateFollowUp(raw.newLoop, { allowedNums, banned }) : null;
  return {
    situationSummary,
    surface: {
      kind,
      headline,
      body: bodyRaw,
      ctaLabel,
      chatPrompt,
      primaryActionId: primaryIdx !== null ? instruments[primaryIdx].id : null
    },
    instruments,
    newLoop
  };
}

function buildDeterministicFallbackSurface(digest, openLoop) {
  if (digest.afterLapse) {
    return {
      situationSummary: "Недавний срыв или тяжёлый разбор — фокус на бережном восстановлении без давления.",
      surface: {
        kind: "gentle_support",
        headline: "Сначала бережный ритм",
        body: "Один спокойный шаг сегодня важнее попыток догнать всё сразу. Можем спокойно разобрать, что давит.",
        ctaLabel: "Поговорить",
        chatPrompt: "Хочу спокойно разобрать сегодняшний день без давления",
        primaryActionId: null
      },
      instruments: [],
      newLoop: null
    };
  }
  if (typeof digest.silenceDays === "number" && digest.silenceDays >= 3) {
    return {
      situationSummary: `Пауза в отметках ${digest.silenceDays} дн. — встречаем мягко и помогаем выбрать лёгкий вход.`,
      surface: {
        kind: "silence_welcome",
        headline: "Рад, что вернулся",
        body: "Пропущенные дни уже позади. Давай выберем один самый простой шаг на сегодня.",
        ctaLabel: "Выбрать шаг",
        chatPrompt: "Я вернулся после паузы — помоги мягко втянуться с одного простого шага",
        primaryActionId: null
      },
      instruments: [],
      newLoop: null
    };
  }
  if (openLoop) {
    return {
      situationSummary: "Есть открытый вопрос из прошлого диалога — держим фокус на нём.",
      surface: {
        kind: "focus",
        headline: "Возврат к начатому",
        body: openLoop.question,
        ctaLabel: "Ответить",
        chatPrompt: null,
        primaryActionId: null
      },
      instruments: [],
      newLoop: null
    };
  }
  return {
    situationSummary: "Обычный рабочий ритм — ждём действий пользователя или нового контекста.",
    surface: {
      kind: "quiet",
      headline: "",
      body: "",
      ctaLabel: "",
      chatPrompt: null,
      primaryActionId: null
    },
    instruments: [],
    newLoop: null
  };
}

export async function runAgentTick({
  db,
  reader,
  obsidian = null,
  notesVaults = null,
  deepseek,
  ownerId,
  model,
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN,
  now = Date.now,
  limitsConfig = {},
  force = false,
  onPersonaChange = null
}) {
  if (!ownerId || !reader)
    return { skipped: "not-configured" };
  const settings = db.getSettings(ownerId);
  if (!settings.enabled)
    return { skipped: "disabled" };
  const nowMs = now();
  const nowIso = new Date(nowMs).toISOString();
  const existingOpen = db.getOpenLoop(ownerId);
  if (existingOpen && nowMs >= effectiveLoopExpiry(existingOpen)) {
    db.closeAgentLoop(ownerId, existingOpen.id, "expired", nowMs);
  }
  const hasNotesConsent = Boolean(settings.notes_consent_at);
  if (!hasNotesConsent) {
    return { skipped: "no-consent" };
  }
  let records = [];
  try {
    records = await reader.all();
  } catch {
    return { skipped: "reader-unavailable" };
  }
  const notes = await readRecentObsidianNotes({ obsidian, notesVaults });
  const persona = typeof db.listClaims === "function" ? db.listClaims(ownerId).filter((c) => c.status !== "rejected") : [];
  const recentLoops = db.listRecentLoops(ownerId, 10);
  const recentActions = db.listRecentAgentActions(ownerId, 15);
  const preDigest = buildWorldDigest(records, {
    notes,
    persona,
    openLoop: db.getOpenLoop(ownerId),
    recentActions,
    nowMs,
    tzOffsetMinutes
  });
  syncExperimentLoops(db, ownerId, preDigest.openExperiments, recentLoops, nowMs, tzOffsetMinutes);
  syncDecisionLoops(db, ownerId, nowMs);
  const currentOpenLoop = db.getOpenLoop(ownerId);
  const { digest, actionSnapshot, copingCardIds, allowedNums } = buildWorldDigest(records, {
    notes,
    persona,
    openLoop: currentOpenLoop,
    recentActions,
    nowMs,
    tzOffsetMinutes
  });
  const digestHash = hashWorldDigest(digest);
  const prevState = db.getAgentState(ownerId);
  if (!force && prevState?.lastDigestHash === digestHash) {
    if (records.length > 0) {
      await maybeRunWeeklyBrief({
        db,
        records,
        notes,
        persona,
        deepseek,
        ownerId,
        model,
        tzOffsetMinutes,
        nowMs,
        limitsConfig,
        onPersonaChange
      }).catch(() => null);
    }
    return { skipped: "unchanged" };
  }
  const banned = [
    ...ru.coachAi.lexicon.banned,
    ...ru.coachAi.lexicon.gamblingActions,
    ...ru.coachAi.lexicon.antiSycophancy,
    ...ru.coachAi.lexicon.antiDependency,
    ...ru.coachAi.lexicon.crisis
  ];
  const withinLimits = (day) => {
    try {
      checkLimits({ db, userId: ownerId, kind: "agentTick", day, ...limitsConfig });
      return true;
    } catch {
      return false;
    }
  };
  let decision = null;
  let modelFailed = false;
  const day = nowIso.slice(0, 10);
  if (deepseek && model && withinLimits(day)) {
    try {
      const res = await deepseek.complete({
        kind: "agentTick",
        model,
        system: AGENT_CORE_SYSTEM_PROMPT,
        user: JSON.stringify(digest),
        maxTokens: 950,
        temperature: 0.35,
        timeoutMs: 90000,
        userId: ownerId
      });
      decision = validateAgentDecision(res?.json, {
        digest,
        actionSnapshot,
        copingCardIds,
        allowedNums,
        banned,
        nowMs,
        tzOffsetMinutes
      });
      db.recordUsage({
        day,
        userId: ownerId,
        kind: "agentTick",
        model,
        failure: !decision,
        hitTokens: res?.usage?.hitTokens ?? 0,
        missTokens: res?.usage?.missTokens ?? 0,
        outTokens: res?.usage?.outTokens ?? 0,
        usd: res?.usage?.usd ?? 0
      });
    } catch (err) {
      modelFailed = true;
      if (err?.usage)
        db.recordUsage({ day, userId: ownerId, kind: "agentTick", model, failure: true, ...err.usage });
    }
    const current = db.getSettings(ownerId);
    if (!current.enabled || current.notes_consent_at !== settings.notes_consent_at)
      return { skipped: "consent-changed" };
  }
  if (!decision) {
    decision = buildDeterministicFallbackSurface(digest, currentOpenLoop);
  }
  db.putAgentState(ownerId, {
    situationSummary: decision.situationSummary,
    surface: decision.surface,
    lastDigestHash: modelFailed ? null : digestHash,
    lastTickAt: nowIso,
    lastUserActivityAt: prevState?.lastUserActivityAt ?? null,
    updatedAt: nowIso
  });
  db.replacePendingAgentActions(ownerId, decision.instruments);
  let createdLoopId = null;
  if (decision.newLoop && !db.getOpenLoop(ownerId)) {
    const normNew = normalizeLoopQuestion(decision.newLoop.question);
    const recentDup = db.listRecentLoops(ownerId, 6).some((l) => normalizeLoopQuestion(l.question) === normNew);
    if (!recentDup && normNew) {
      createdLoopId = `agent:${randomUUID().slice(0, 10)}`;
      db.upsertAgentLoop(ownerId, {
        id: createdLoopId,
        question: decision.newLoop.question,
        source: "agent",
        experimentId: null,
        whenKind: decision.newLoop.when,
        notBefore: computeNotBefore(decision.newLoop.when, nowMs, tzOffsetMinutes),
        firstShownAt: null,
        expiresAt: nowMs + LOOP_TTL_MS,
        status: "open",
        private: notes.length > 0 || digest.recentThoughts.length > 0 || digest.recentUrges.length > 0,
        createdAt: nowMs,
        closedAt: null
      });
    }
  }
  if (records.length > 0) {
    await maybeRunWeeklyBrief({
      db,
      records,
      notes,
      persona,
      deepseek,
      ownerId,
      model,
      tzOffsetMinutes,
      nowMs,
      limitsConfig,
      onPersonaChange
    }).catch(() => null);
  }
  return {
    ok: true,
    surfaceKind: decision.surface.kind,
    instrumentsCount: decision.instruments.length,
    createdLoopId
  };
}
