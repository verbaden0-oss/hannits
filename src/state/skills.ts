import { create } from 'zustand'
import { db } from '../db/schema'
import type { PlanStage, RepCard, Session, Skill, SkillKind, Weekday } from '../db/types'
import { diffDays, today } from '../engine/dates'
import { buildPlan, replanFrom, shouldAdvanceStage, shouldSlowDown, weeklyCompletion, type SlowDownOption } from '../engine/plan'
import { scheduleCard } from '../engine/srs'
import { useProfileStore } from './profile'

export interface NewSkillInput {
  kind: SkillKind
  title: string
  goal: string
  /** Стартовый уровень 1–5. */
  startLevel: number
  minutesPerSession: number
  days: Weekday[]
  /** Только для навыков: 2–4 недели. */
  stageWeeks?: number
}

export interface NewSessionInput {
  minutes?: number
  /** Цель сессии: «что улучшаю сегодня». */
  focus?: string | null
  /** Самооценка 1–10. */
  rating: number
  date?: string
}

function clampStageWeeks(kind: SkillKind, weeks: number): number {
  if (kind === 'hobby') return 3
  return Math.min(4, Math.max(2, Math.round(weeks)))
}

/** Принадлежит ли сессия текущему этапу навыка (без двойного зачёта сессий дня перехода). */
export function isCurrentStageSession(skill: Skill, session: Session): boolean {
  if (session.skillId !== skill.id) return false
  if (session.stageIndex !== undefined) return session.stageIndex === skill.currentStage
  if (skill.stagePriorSessionIds?.includes(session.id)) return false
  const started = skill.stageStartedAt ?? skill.createdAt
  return session.date >= started
}

/** Готов ли переход на следующий этап: навык — пороги 80% и 7, хобби — по сроку этапа. */
function computeStageReady(skill: Skill, sessions: readonly Session[], date: string): boolean {
  const stage = skill.stages[skill.currentStage]
  if (!stage) return false
  const started = skill.stageStartedAt ?? skill.createdAt

  if (skill.kind === 'hobby') {
    return Math.floor(diffDays(started, date) / 7) >= stage.weeks
  }
  const stageSessions = sessions.filter((s) => isCurrentStageSession(skill, s) && s.date <= date)
  const done = stageSessions.length
  const avg = done > 0 ? stageSessions.reduce((sum, s) => sum + s.rating, 0) / done : 0
  return shouldAdvanceStage('skill', done, stage.targetSessions, avg)
}

/**
 * Нужно ли предложение замедлиться: две последние полные недели этапа < 50%.
 * Недели до начала этапа (и до прошлого ответа на предложение) не считаются; у пройденного плана — никогда.
 */
function slowDownNeeded(skill: Skill, sessions: readonly Session[], date: string): boolean {
  if (!skill.stages[skill.currentStage]) return false
  const stageStart = skill.stageStartedAt ?? skill.createdAt
  const from = skill.slowDownAt && skill.slowDownAt > stageStart ? skill.slowDownAt : stageStart
  const dates = sessions.filter((s) => isCurrentStageSession(skill, s)).map((s) => s.date)
  return shouldSlowDown(weeklyCompletion(dates, skill.days.length, from, date))
}

interface SkillState {
  loaded: boolean
  skills: Skill[]
  sessions: Session[]
  cards: RepCard[]
  /** Готов ли переход на следующий этап (предлагается, не применяется сам). */
  stageReady: Record<string, boolean>
  /** Две недели подряд < 50% — предложение замедлиться. */
  slowDown: Record<string, boolean>

  load(): Promise<void>
  create(input: NewSkillInput): Promise<string>
  addSession(skillId: string, input: NewSessionInput): Promise<void>
  addCard(skillId: string, front: string, back: string): Promise<string>
  removeCard(cardId: string): Promise<void>
  reviewCard(cardId: string, success: boolean): Promise<void>
  /** Принятое предложение: переход на следующий этап. */
  advanceStage(skillId: string): Promise<void>
  /** Карточки навыка, которые пора показать. */
  dueCards(skillId: string, date?: string): RepCard[]
  /** Принятое предложение замедлиться: продлить этап на неделю или сократить сессию на шаг. */
  applySlowDown(skillId: string, option: SlowDownOption): Promise<void>
  /** «Позже» для предложения замедлиться. */
  dismissSlowDown(skillId: string): Promise<void>
  /** Удалить навык вместе с сессиями и карточками. */
  remove(skillId: string): Promise<void>
  /** Правка навыка; при смене дней, длины сессии или этапа пересчитываются текущий и будущие этапы. */
  update(skillId: string, patch: SkillEdit): Promise<void>
  /** Восстановить полный снимок навыка, например при отмене действия Наставника. */
  putSnapshot(skill: Skill): Promise<void>
}

export interface SkillEdit {
  title?: string
  goal?: string
  days?: Weekday[]
  minutesPerSession?: number
  stageWeeks?: number
}

/** Предпросмотр плана для конструктора: те же правила, что при создании. */
export function previewPlan(input: Pick<NewSkillInput, 'kind' | 'startLevel' | 'minutesPerSession' | 'days' | 'stageWeeks'>): PlanStage[] {
  const level = Math.min(5, Math.max(1, Math.round(input.startLevel))) as 1 | 2 | 3 | 4 | 5
  return buildPlan({
    level,
    kind: input.kind,
    baseMinutes: Math.max(1, Math.round(input.minutesPerSession)),
    daysPerWeek: input.days.length,
    stageWeeks: input.stageWeeks,
  }).stages
}

/** Шаг сокращения сессии при замедлении, минут. */
const SHORTEN_STEP = 5

// Preserve the primary-key order of Dexie toArray(), including ties in review queues.
function upsertById<T extends { id: string }>(rows: T[], row: T): T[] {
  const next = rows.slice()
  const i = next.findIndex(item => item.id >= row.id)
  if (i < 0) next.push(row)
  else next.splice(i, next[i].id === row.id ? 1 : 0, row)
  return next
}

export const useSkillStore = create<SkillState>()((set, get) => ({
  loaded: false,
  skills: [],
  sessions: [],
  cards: [],
  stageReady: {},
  slowDown: {},

  async load() {
    const [skills, sessions, cards] = await Promise.all([
      db.skills.toArray(),
      db.sessions.toArray(),
      db.cards.toArray(),
    ])
    const date = today()
    const ready: Record<string, boolean> = {}
    const slowing: Record<string, boolean> = {}
    for (const skill of skills) {
      ready[skill.id] = computeStageReady(skill, sessions, date)
      slowing[skill.id] = slowDownNeeded(skill, sessions, date)
    }
    set({ skills, sessions, cards, stageReady: ready, slowDown: slowing, loaded: true })
  },

  async create(input) {
    const date = today()
    const level = Math.min(5, Math.max(1, Math.round(input.startLevel)))
    const plan = buildPlan({
      level: level as 1 | 2 | 3 | 4 | 5,
      kind: input.kind,
      baseMinutes: Math.max(1, Math.round(input.minutesPerSession)),
      daysPerWeek: input.days.length,
      stageWeeks: input.stageWeeks,
    })
    const skill: Skill = {
      id: crypto.randomUUID(),
      kind: input.kind,
      title: input.title,
      goal: input.goal,
      startLevel: level,
      minutesPerSession: input.minutesPerSession,
      days: input.days,
      stageWeeks: clampStageWeeks(input.kind, input.stageWeeks ?? 3),
      stages: plan.stages,
      currentStage: 0,
      stageStartedAt: date,
      xp: 0,
      createdAt: date,
    }
    await db.skills.add(skill)
    set({
      skills: [...get().skills, skill],
      stageReady: { ...get().stageReady, [skill.id]: computeStageReady(skill, get().sessions, date) },
      slowDown: { ...get().slowDown, [skill.id]: false },
    })
    return skill.id
  },

  async addSession(skillId, input) {
    const skill = get().skills.find((s) => s.id === skillId)
    if (!skill) return
    const date = input.date ?? today()
    const stage = skill.stages[skill.currentStage]
    const minutes = input.minutes ?? (stage ? stage.minutes : skill.minutesPerSession)
    const session: Session = {
      id: crypto.randomUUID(),
      skillId,
      date,
      minutes: Math.max(1, Math.round(minutes)),
      focus: input.focus ?? null,
      rating: Math.min(10, Math.max(1, Math.round(input.rating))),
      stageIndex: skill.currentStage,
    }
    await db.sessions.add(session)

    // Опыт (XP) не копится в записи навыка, а считается из сессий (skillXp): иначе при синхронизации
    // двух устройств прибавка одного терялась бы — запись навыка побеждает целиком.
    const saved = await db.sessions.get(session.id)
    if (!saved) return
    const sessions = get().loaded ? upsertById(get().sessions, saved) : await db.sessions.toArray()
    set({
      sessions,
      stageReady: { ...get().stageReady, [skillId]: computeStageReady(skill, sessions, date) },
      slowDown: { ...get().slowDown, [skillId]: slowDownNeeded(skill, sessions, date) },
    })
  },

  async addCard(skillId, front, back) {
    const date = today()
    const card: RepCard = {
      id: crypto.randomUUID(),
      skillId,
      front,
      back,
      // 0 — новая: показать сегодня, после «Помню» — через 1 день (раньше сразу через 3: шаг «1 день» терялся).
      intervalDays: 0,
      dueDate: date,
      createdAt: date,
    }
    await db.cards.add(card)
    const saved = await db.cards.get(card.id)
    if (saved) set({ cards: get().loaded ? upsertById(get().cards, saved) : await db.cards.toArray() })
    return card.id
  },

  async removeCard(cardId) {
    await db.cards.delete(cardId)
    set({ cards: get().loaded ? get().cards.filter(c => c.id !== cardId) : await db.cards.toArray() })
  },

  async reviewCard(cardId, success) {
    const card = await db.cards.get(cardId)
    if (!card) return
    const next = scheduleCard(card.intervalDays, success, today())
    await db.cards.put({ ...card, intervalDays: next.intervalDays, dueDate: next.dueDate })
    const saved = await db.cards.get(card.id)
    if (saved) set({ cards: get().loaded ? upsertById(get().cards, saved) : await db.cards.toArray() })
  },

  async advanceStage(skillId) {
    const skill = get().skills.find((s) => s.id === skillId)
    if (!skill) return
    const date = today()
    const nextStage = Math.min(skill.stages.length, skill.currentStage + 1)
    const priorIds = get()
      .sessions
      .filter((s) => s.skillId === skillId && s.date >= date)
      .map((s) => s.id)
    const updated: Skill = {
      ...skill,
      currentStage: nextStage,
      stageStartedAt: date,
      stagePriorSessionIds: priorIds,
    }
    await db.skills.put(updated)
    set({
      skills: get().skills.map((s) => (s.id === skillId ? updated : s)),
      stageReady: { ...get().stageReady, [skillId]: false },
      slowDown: { ...get().slowDown, [skillId]: false },
    })
    if (nextStage >= skill.stages.length) {
      await useProfileStore.getState().grantAchievements()
    }
  },

  dueCards(skillId, date = today()) {
    const cards = get().cards.filter((c) => c.skillId === skillId)
    return cards.filter((c) => c.dueDate <= date)
  },

  async applySlowDown(skillId, option) {
    const skill = get().skills.find((s) => s.id === skillId)
    const stage = skill?.stages[skill.currentStage]
    if (!skill || !stage) return
    const date = today()
    const days = skill.days.length
    const changed: PlanStage =
      option === 'extend'
        ? { ...stage, weeks: stage.weeks + 1, targetSessions: days * (stage.weeks + 1) }
        : { ...stage, minutes: Math.max(SHORTEN_STEP, stage.minutes - SHORTEN_STEP) }
    const stages = skill.stages.map((s, i) => (i === skill.currentStage ? changed : s))
    const updated: Skill = { ...skill, stages, slowDownAt: date }
    await db.skills.put(updated)
    set({
      skills: get().skills.map((s) => (s.id === skillId ? updated : s)),
      stageReady: { ...get().stageReady, [skillId]: computeStageReady(updated, get().sessions, date) },
      slowDown: { ...get().slowDown, [skillId]: false },
    })
  },

  async dismissSlowDown(skillId) {
    // «Позже» запоминается в базе: после перезапуска то же предложение не всплывает снова.
    const skill = get().skills.find((s) => s.id === skillId)
    set({ slowDown: { ...get().slowDown, [skillId]: false } })
    if (!skill) return
    const updated: Skill = { ...skill, slowDownAt: today() }
    await db.skills.put(updated)
    set({ skills: get().skills.map((s) => (s.id === skillId ? updated : s)) })
  },

  async update(skillId, patch) {
    const skill = get().skills.find((s) => s.id === skillId)
    if (!skill) return
    const days = patch.days && patch.days.length > 0 ? patch.days : skill.days
    const minutesPerSession = Math.max(5, Math.round(patch.minutesPerSession ?? skill.minutesPerSession))
    const stageWeeks = clampStageWeeks(skill.kind, patch.stageWeeks ?? skill.stageWeeks)
    const planChanged =
      days.join() !== skill.days.join() || minutesPerSession !== skill.minutesPerSession || stageWeeks !== skill.stageWeeks
    const stages = planChanged
      ? replanFrom(skill.stages, skill.currentStage, {
          level: Math.min(5, Math.max(1, skill.startLevel)) as 1 | 2 | 3 | 4 | 5,
          kind: skill.kind,
          baseMinutes: minutesPerSession,
          daysPerWeek: days.length,
          stageWeeks,
        })
      : skill.stages
    const updated: Skill = {
      ...skill,
      title: patch.title?.trim() || skill.title,
      goal: patch.goal !== undefined ? patch.goal.trim() : skill.goal,
      days,
      minutesPerSession,
      stageWeeks,
      stages,
    }
    await db.skills.put(updated)
    const date = today()
    const sessions = get().sessions
    set({
      skills: get().skills.map((s) => (s.id === skillId ? updated : s)),
      stageReady: { ...get().stageReady, [skillId]: computeStageReady(updated, sessions, date) },
      slowDown: { ...get().slowDown, [skillId]: slowDownNeeded(updated, sessions, date) },
    })
  },

  async putSnapshot(skill) {
    await db.skills.put(skill)
    const current = get()
    const date = today()
    set({
      skills: current.skills.some((item) => item.id === skill.id)
        ? current.skills.map((item) => (item.id === skill.id ? skill : item))
        : [...current.skills, skill],
      stageReady: {
        ...current.stageReady,
        [skill.id]: computeStageReady(skill, current.sessions, date),
      },
      slowDown: {
        ...current.slowDown,
        [skill.id]: slowDownNeeded(skill, current.sessions, date),
      },
    })
  },

  async remove(skillId) {
    await db.transaction('rw', [db.skills, db.sessions, db.cards], async () => {
      await db.skills.delete(skillId)
      await db.sessions.where('skillId').equals(skillId).delete()
      await db.cards.where('skillId').equals(skillId).delete()
    })
    const stageReady = { ...get().stageReady }
    const slowDown = { ...get().slowDown }
    delete stageReady[skillId]
    delete slowDown[skillId]
    set({
      skills: get().skills.filter((s) => s.id !== skillId),
      sessions: get().sessions.filter((s) => s.skillId !== skillId),
      cards: get().cards.filter((c) => c.skillId !== skillId),
      stageReady,
      slowDown,
    })
  },
}))
