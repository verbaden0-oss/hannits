import { ru } from "../../src/content/ru.ts";
import { sectionFor } from "./persona-sections.js";
import { checkLimits } from "./limits.js";
import { scrub } from "./scrub.js";
import { validateCoachText } from "../../src/engine/coach/validate.ts";
import { selectPersonaForAgent } from "./persona-chat.js";

const DEFAULT_TZ_OFFSET_MIN = 180;
const WEEKLY_BRIEF_SYSTEM_PROMPT = `Ты — персональный ИИ-советник и стратег в приложении Stride. Раз в неделю (воскресным вечером или в понедельник) ты готовишь короткий Стратегический Обзор недели для человека.
На вход получаешь JSON: статистику Stride за 7 дней (привычки, завершённые/просроченные задачи, среднее настроение/энергия/стресс, активные цели, недавние решения и закрытые петли), срез Карты Личности (persona: особенно approach, values, strengths, direction) и свежие заметки ObsidianWeb (notes).

Строгие правила:
1. Пиши по-русски на \xABты\xBB, живо, ясно и по делу — без канцелярита, стыда, markdown (*, #, \`) и эмодзи.
2. Опирайся на факты, числа и темы из входного JSON. Не придумывай цифры и факты.
3. Связывай действия в Stride с темами из заметок Obsidian и целями человека, учитывая его стиль (approach).
4. Отвечай строго валидным JSON:
{
  "headline": "Короткий точный заголовок недели (до 68 симв)",
  "synthesis": "2–3 живых предложения: куда ушла энергия, что сработало, что заметил между Stride и заметками (до 270 симв)",
  "mainLever": "Один главный стратегический рычаг на следующую неделю (до 150 симв)",
  "strategicQuestion": "Один сильный вопрос для разбора в чате советника (до 135 симв)"
}`;

function localDateParts(nowMs, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN) {
  const offsetMs = (Number.isFinite(tzOffsetMinutes) ? tzOffsetMinutes : DEFAULT_TZ_OFFSET_MIN) * 60000;
  const d = new Date(nowMs + offsetMs);
  return {
    date: d.toISOString().slice(0, 10),
    weekday: d.getUTCDay(),
    hour: d.getUTCHours(),
    utcDate: d
  };
}

function isoWeekKey(nowMs, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN) {
  const { utcDate } = localDateParts(nowMs, tzOffsetMinutes);
  const d = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function isWeeklyBriefWindow(nowMs, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN) {
  const { weekday, hour } = localDateParts(nowMs, tzOffsetMinutes);
  return weekday === 0 && hour >= 18 || weekday === 1 && hour <= 14;
}

function briefMoment(nowMs, tzOffsetMinutes) {
  const { weekday } = localDateParts(nowMs, tzOffsetMinutes);
  return weekday === 1 && isWeeklyBriefWindow(nowMs, tzOffsetMinutes) ? nowMs - 86400000 : nowMs;
}

function isLastBriefHour(nowMs, tzOffsetMinutes) {
  const { weekday, hour } = localDateParts(nowMs, tzOffsetMinutes);
  return weekday === 1 && hour === 14;
}

function cleanLine(value, maxLen) {
  if (typeof value !== "string")
    return "";
  return scrub(value).replace(/[*_`#]+/g, "").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function daysBetween(fromDate, toDate) {
  if (typeof fromDate !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(fromDate))
    return null;
  const a = Date.parse(`${fromDate.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${toDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b))
    return null;
  return Math.round((b - a) / 86400000);
}

function avg(nums) {
  if (nums.length === 0)
    return null;
  return Math.round(nums.reduce((s, n) => s + n, 0) / nums.length * 10) / 10;
}

function buildWeeklySynthesisInput(records, { notes = [], persona = [], decisions = [], recentLoops = [], nowMs, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN } = {}) {
  const { date } = localDateParts(nowMs, tzOffsetMinutes);
  const weekKey = isoWeekKey(nowMs, tzOffsetMinutes);
  let habitsDone = 0;
  let habitsMini = 0;
  let tasksCompleted = 0;
  let tasksOverdue = 0;
  const moods = [];
  const energies = [];
  const stresses = [];
  const activeGoals = [];
  for (const row of Array.isArray(records) ? records : []) {
    if (!row || row.deleted || !row.data || typeof row.data !== "object")
      continue;
    const { tbl, rid, data } = row;
    if (tbl === "checkins") {
      const diff = daysBetween(data.date, date);
      if (diff !== null && diff >= 0 && diff < 7) {
        if (data.status === "done")
          habitsDone += 1;
        else if (data.status === "mini")
          habitsMini += 1;
      }
    } else if (tbl === "tasks") {
      if (data.status === "done") {
        const diff = daysBetween(data.completedAt || data.date, date);
        if (diff !== null && diff >= 0 && diff < 7)
          tasksCompleted += 1;
      } else if (data.status === "open" && typeof data.date === "string" && data.date < date) {
        tasksOverdue += 1;
      }
    } else if (tbl === "reflections") {
      const diff = daysBetween(data.date, date);
      if (diff !== null && diff >= 0 && diff < 7) {
        if (typeof data.mood === "number")
          moods.push(data.mood);
        if (typeof data.energy === "number")
          energies.push(data.energy);
        if (typeof data.stress === "number")
          stresses.push(data.stress);
      }
    } else if (tbl === "goals" && data.status === "active" && activeGoals.length < 5) {
      activeGoals.push({ id: rid, title: cleanLine(data.title, 70), targetDate: typeof data.targetDate === "string" ? data.targetDate : null });
    }
  }
  const metrics = {
    habitsDone,
    habitsMini,
    tasksCompleted,
    tasksOverdue,
    avgMood: avg(moods),
    avgEnergy: avg(energies),
    avgStress: avg(stresses)
  };
  const allowedNums = new Set([1, 2, 3, 4, 5, 7, 10, 14, 30]);
  for (const n of [habitsDone, habitsMini, tasksCompleted, tasksOverdue, activeGoals.length]) {
    if (Number.isInteger(n) && n >= 0)
      allowedNums.add(n);
  }
  for (const value of [metrics.avgMood, metrics.avgEnergy, metrics.avgStress]) {
    if (value !== null)
      for (const part of String(value).split("."))
        allowedNums.add(Number(part));
  }
  return {
    weekKey,
    metrics,
    allowedNums,
    payload: {
      today: date,
      weekKey,
      metrics,
      activeGoals,
      recentDecisions: (Array.isArray(decisions) ? decisions : []).slice(0, 4).map((d) => ({
        title: cleanLine(d.title, 70),
        chosenOption: cleanLine(d.chosenOption, 50),
        status: d.status
      })),
      closedLoops: (Array.isArray(recentLoops) ? recentLoops : []).filter((l) => l.status === "answered").slice(0, 4).map((l) => cleanLine(l.question, 90)),
      persona: selectPersonaForAgent(persona, 8).map((c) => ({
        section: sectionFor(c.dimension) ?? c.dimension,
        statement: cleanLine(c.statement, 120)
      })),
      notes: (Array.isArray(notes) ? notes : []).slice(0, 4).map((n) => ({
        title: cleanLine(n.title, 70),
        excerpt: cleanLine(n.excerpt, 600)
      }))
    }
  };
}

function validateWeeklyBrief(raw, { banned = [], allowedNums = null } = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return null;
  const headline = cleanLine(raw.headline, 72);
  const synthesis = cleanLine(raw.synthesis, 280);
  const mainLever = cleanLine(raw.mainLever, 160);
  const strategicQuestion = cleanLine(raw.strategicQuestion, 140);
  if (headline.length < 6 || synthesis.length < 18 || mainLever.length < 8 || strategicQuestion.length < 8)
    return null;
  const combined = `${headline}. ${synthesis} ${mainLever} ${strategicQuestion}`;
  const check = validateCoachText(combined, {
    maxChars: 750,
    maxSentences: 12,
    allowedNumbers: allowedNums ?? undefined,
    bannedWords: banned
  });
  if (!check.ok)
    return null;
  return { headline, synthesis, mainLever, strategicQuestion };
}

function buildDeterministicWeeklyBrief(input) {
  const { metrics, payload } = input;
  const goalTitle = payload.activeGoals[0]?.title;
  const noteTitle = payload.notes[0]?.title;
  const doneTotal = metrics.habitsDone + metrics.habitsMini;
  const headline = doneTotal > 0 || metrics.tasksCompleted > 0 ? `Итог недели: ${doneTotal} отм. и ${metrics.tasksCompleted} задач` : "Спокойная точка отсчёта новой недели";
  const parts = [];
  if (goalTitle)
    parts.push(`В фокусе остаётся цель \xAB${goalTitle}\xBB.`);
  if (noteTitle)
    parts.push(`В заметках чаще звучит тема \xAB${noteTitle}\xBB.`);
  if (metrics.tasksOverdue > 0)
    parts.push(`Накопилось ${metrics.tasksOverdue} отложенных задач — лучше разгрузить лишнее до вторника.`);
  if (parts.length === 0)
    parts.push("Зафиксируй один ясный приоритет на эту неделю, чтобы энергия не распылялась.");
  return {
    headline,
    synthesis: parts.join(" ").slice(0, 270),
    mainLever: "Выбери одну главную развилку недели и отсеки 2 второстепенные задачи.",
    strategicQuestion: "Какое одно решение на этой неделе даст самый заметный сдвиг через месяц?"
  };
}

export async function maybeRunWeeklyBrief({
  db,
  records,
  notes = [],
  persona = [],
  deepseek = null,
  ownerId,
  model = null,
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN,
  nowMs = Date.now(),
  limitsConfig = {},
  force = false,
  onPersonaChange = null
}) {
  if (!ownerId || !db)
    return { skipped: "not-configured" };
  const settings = db.getSettings(ownerId);
  if (!settings.enabled || !settings.notes_consent_at || settings.pacing === "afterLapse") {
    return { skipped: "blocked-by-state" };
  }
  const briefMs = briefMoment(nowMs, tzOffsetMinutes);
  const weekKey = isoWeekKey(briefMs, tzOffsetMinutes);
  const existing = typeof db.getLatestWeeklyBrief === "function" ? db.getLatestWeeklyBrief(ownerId) : null;
  if (!force && (!isWeeklyBriefWindow(nowMs, tzOffsetMinutes) || existing?.weekKey === weekKey)) {
    return { skipped: "not-due" };
  }
  const decisions = typeof db.listDecisions === "function" ? db.listDecisions(ownerId, 12) : [];
  const recentLoops = typeof db.listRecentLoops === "function" ? db.listRecentLoops(ownerId, 10) : [];
  const input = buildWeeklySynthesisInput(records, { notes, persona, decisions, recentLoops, nowMs: briefMs, tzOffsetMinutes });
  const banned = [
    ...ru.coachAi.lexicon.banned,
    ...ru.coachAi.lexicon.gamblingActions,
    ...ru.coachAi.lexicon.antiSycophancy,
    ...ru.coachAi.lexicon.antiDependency,
    ...ru.coachAi.lexicon.crisis
  ];
  let parsed = null;
  if (deepseek && model) {
    const day = new Date(nowMs).toISOString().slice(0, 10);
    try {
      checkLimits({ db, userId: ownerId, kind: "weeklyBrief", day, ...limitsConfig });
      const res = await deepseek.complete({
        kind: "weeklyBrief",
        model,
        system: WEEKLY_BRIEF_SYSTEM_PROMPT,
        user: JSON.stringify(input.payload),
        maxTokens: 600,
        temperature: 0.35,
        timeoutMs: 90000,
        userId: ownerId
      });
      parsed = validateWeeklyBrief(res?.json, { banned, allowedNums: input.allowedNums });
      db.recordUsage({
        day,
        userId: ownerId,
        kind: "weeklyBrief",
        model,
        failure: !parsed,
        hitTokens: res?.usage?.hitTokens ?? 0,
        missTokens: res?.usage?.missTokens ?? 0,
        outTokens: res?.usage?.outTokens ?? 0,
        usd: res?.usage?.usd ?? 0
      });
    } catch (err) {
      if (err?.usage)
        db.recordUsage({ day, userId: ownerId, kind: "weeklyBrief", model, failure: true, ...err.usage });
      if (!force && !isLastBriefHour(nowMs, tzOffsetMinutes))
        return { skipped: "model-error" };
    }
    const current = db.getSettings(ownerId);
    if (!current.enabled || current.notes_consent_at !== settings.notes_consent_at)
      return { skipped: "consent-changed" };
  }
  if (!parsed) {
    if (existing?.weekKey === weekKey)
      return { skipped: "kept-existing" };
    parsed = buildDeterministicWeeklyBrief(input);
  }
  const saved = db.putWeeklyBrief(ownerId, {
    weekKey,
    headline: parsed.headline,
    synthesis: parsed.synthesis,
    mainLever: parsed.mainLever,
    strategicQuestion: parsed.strategicQuestion,
    metrics: input.metrics,
    createdAt: nowMs
  });
  onPersonaChange?.();
  return { ok: true, weekKey, brief: saved };
}
