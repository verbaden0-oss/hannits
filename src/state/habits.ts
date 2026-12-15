import { create } from 'zustand'
import { db } from '../db/schema'
import type { Checkin, CheckinStatus, Habit, Weekday } from '../db/types'
import { addDays, isValidDate, today } from '../engine/dates'
import { computeStreak, computeWeeklyStreak, type CheckinEntry, type StreakResult } from '../engine/streak'
import { computeLevelSuggestion, computeRuns, type LevelSuggestion } from '../engine/levels'
import { rollSurprise } from '../engine/rewards'
import { useProfileStore } from './profile'
import { useDeviceStore } from './device'
import { useRecoveryStore } from './recovery'
import { useUiStore } from './ui'
import { useCoachAiStore } from './coachAi'
import { categoryColor } from '../db/categoryColors'
import { ru } from '../content/ru'

export interface NewCustomHabit {
  title: string
  mini: string
  full: string
  days: Weekday[]
  time?: string | null
  icon: string
  color: string
  anchor?: string | null
  identity?: string | null
  place?: string | null
  fallback?: string | null
  allowance?: string | null
  signature?: string | null
  /** Привычка из каталога, настроенная в конструкторе. */
  catalogId?: string | null
  /** Уровни; по умолчанию [mini, full]. */
  progression?: string[]
  /** Стартовый уровень — индекс в progression. */
  level?: number
  /** Привычка-счётчик: цель за день (≥2) и единица. */
  targetCount?: number | null
  unit?: string | null
  /** «N раз в неделю» (≥1) — гибкое расписание в любые дни. */
  weeklyTarget?: number | null
}

interface HabitState {
  loaded: boolean
  habits: Habit[]
  checkins: Checkin[]
  /** Серия по каждой привычке, посчитанная на «сегодня». */
  streaks: Record<string, StreakResult>
  /** Предложение по уровню по каждой привычке. */
  proposals: Record<string, Exclude<LevelSuggestion, null>>

  load(): Promise<void>
  addFromCatalog(catalogId: string, days?: Weekday[]): Promise<string>
  addCustom(input: NewCustomHabit): Promise<string>
  update(id: string, patch: Partial<Habit>): Promise<void>
  /** Одно действие для экрана «Сегодня»: отметить сделано или снять отметку. */
  toggleCheckin(habitId: string): Promise<void>
  mark(habitId: string, status: CheckinStatus, forDate?: string): Promise<void>
  /** Привычка-счётчик: +1 за день (например, стакан воды). При достижении цели — «сделано». */
  bumpCount(habitId: string, forDate?: string): Promise<void>
  /** «Сделал вчера, забыл отметить» — только вчерашний день, без сюрприза. */
  markYesterday(habitId: string): Promise<void>
  acceptProposal(habitId: string): Promise<void>
  /** «Позже»: убрать предложение до следующего пересчёта. */
  declineProposal(habitId: string): Promise<void>
  /** Вернуть сегодняшнюю отметку ровно такой, какой она была (вместе со счётчиком); null — отметки не было. */
  restoreToday(habitId: string, checkin: Checkin | null): Promise<void>
  /** Снять сегодняшнюю отметку (любой статус). */
  clearToday(habitId: string): Promise<void>
  /** В архив; тост с «Отменить». */
  archive(habitId: string): Promise<void>
  /** Вернуть из архива. */
  restore(habitId: string): Promise<void>
  /** Удалить навсегда вместе с отметками (из архива, с подтверждением). */
  removeForever(habitId: string): Promise<void>
  /** Новый порядок активных привычек на «Пути» (массив id в нужном порядке). */
  reorder(ids: string[]): Promise<void>
}

function newId(): string {
  return crypto.randomUUID()
}

/** Запасной срок, если кадр не наступил (вкладка в фоне). */
const PAINT_FALLBACK_MS = 120

/** Выполнить после ближайшей отрисовки, чтобы отметка появилась мгновенно. Без экрана (тесты) — сразу. */
async function afterPaint(job: () => Promise<void>): Promise<void> {
  if (typeof requestAnimationFrame !== 'function') return job()
  let started = false
  const run = () => {
    if (started) return
    started = true
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    void job().catch(() => undefined)
  }
  const frame = requestAnimationFrame(run)
  const timer = setTimeout(run, PAINT_FALLBACK_MS)
}

/** Порядок привычек: по sortOrder (нет — в конец), при равенстве — по дате создания. */
function byOrder(a: Habit, b: Habit): number {
  return (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER) || a.createdAt.localeCompare(b.createdAt)
}

/**
 * Id отметки детерминирован: «привычка:дата». Два устройства, отметившие один день, дают одну запись,
 * а не две с конфликтом уникального индекса [habitId+date] (важно для синхронизации).
 */
export function checkinId(habitId: string, date: string): string {
  return `${habitId}:${date}`
}

/**
 * Записать отметку за день, сохранив id уже существующей (иначе — детерминированный `habitId:date`).
 * Общая часть `toggleCheckin`, `mark` и `markYesterday`.
 */
async function writeCheckin(habitId: string, date: string, status: CheckinStatus): Promise<void> {
  const existing = await db.checkins.where('[habitId+date]').equals([habitId, date]).first()
  const habit = useHabitStore.getState().habits.find((h) => h.id === habitId)
  const target = habit?.targetCount && habit.targetCount >= 2 ? habit.targetCount : null
  const count =
    target === null
      ? undefined
      : status === 'done'
        ? target
        : status === 'mini'
          ? Math.max(1, existing?.count ?? 0)
          : existing?.count && existing.count > 0
            ? existing.count
            : undefined
  await db.checkins.put({
    id: existing?.id ?? checkinId(habitId, date),
    habitId,
    date,
    status,
    ...(count !== undefined ? { count } : {}),
  })
  if (status === 'done' || status === 'mini') {
    useCoachAiStore.getState().recordHabitCheckinOutcome(habitId)
  }
}

/** Добавить новую привычку в базу и в стор, пересчитать её серию. Общая часть `addFromCatalog` и `addCustom`. */
async function commitNewHabit(habit: Habit): Promise<string> {
  // Новая привычка — в конец списка: sortOrder = максимум + 1.
  const state = useHabitStore.getState()
  const sortOrder = state.habits.reduce((m, h) => Math.max(m, h.sortOrder ?? 0), 0) + 1
  const withOrder: Habit = { ...habit, sortOrder }
  await db.habits.add(withOrder)
  const { habits, streaks } = useHabitStore.getState()
  const { streak } = await syncHabit(withOrder, [])
  useHabitStore.setState({ habits: [...habits, withOrder], streaks: { ...streaks, [withOrder.id]: streak } })
  return withOrder.id
}

function groupCheckinEntries(checkins: readonly Checkin[]): Map<string, CheckinEntry[]> {
  const byHabit = new Map<string, CheckinEntry[]>()
  for (const c of checkins) {
    let list = byHabit.get(c.habitId)
    if (!list) {
      list = []
      byHabit.set(c.habitId, list)
    }
    list.push({ date: c.date, status: c.status })
  }
  return byHabit
}

/** С какой даты (не включая) считать серии для предложений уровня: смена уровня или «позже». */
function proposalSince(habit: Habit): string | null {
  const a = habit.levelChangedAt
  const b = habit.proposalSnoozedAt ?? null
  if (a && b) return a > b ? a : b
  return a ?? b
}

/** Нижняя граница окна оценки уровня: дата создания, возврата из архива или смены расписания. */
function habitWindowStart(habit: Habit): string {
  let start = habit.createdAt
  if (habit.restoredAt && habit.restoredAt > start) start = habit.restoredAt
  if (habit.scheduleChangedAt && habit.scheduleChangedAt > start) start = habit.scheduleChangedAt
  return start
}

function suggestionFor(habit: Habit, entries: CheckinEntry[], streak: StreakResult, date: string): LevelSuggestion {
  // Недельные привычки растят уровень не по дневной серии — предложения уровня им не показываем.
  if (habit.weeklyTarget && habit.weeklyTarget >= 1) return null
  const runs = computeRuns(habit.days, entries, streak.freezeDates, date, proposalSince(habit), habitWindowStart(habit))
  return computeLevelSuggestion(runs, habit.progression.length, habit.level)
}

/** Серия привычки + запись заморозок пропущенных дней в базу. Возвращает серию и флаг новых записей. */
async function syncHabit(habit: Habit, entries: CheckinEntry[]): Promise<{ streak: StreakResult; froze: boolean }> {
  const date = today()
  // «N раз в неделю»: серия считается по неделям, заморозок/пропусков по дням нет.
  if (habit.weeklyTarget && habit.weeklyTarget >= 1) {
    return { streak: computeWeeklyStreak(entries, habit.weeklyTarget, date, habit.createdAt), froze: false }
  }
  const streak = computeStreak(habit.days, entries, date, habit.createdAt, {
    pausedPeriods: habit.pausedPeriods,
    scheduleChangedAt: habit.scheduleChangedAt,
  })

  // Архивная привычка заморозки не копит (раньше — по одной в неделю, и всё уходило на сервер).
  // После возврата из архива дни архива тоже не «замораживаются» задним числом.
  if (habit.archived) return { streak, froze: false }
  const byDate = new Map(entries.map((e) => [e.date, e.status]))
  let froze = false
  for (const freezeDate of streak.freezeDates) {
    if (habit.restoredAt && freezeDate < habit.restoredAt) continue
    if (!byDate.has(freezeDate)) {
      await db.checkins.put({
        id: checkinId(habit.id, freezeDate),
        habitId: habit.id,
        date: freezeDate,
        status: 'freeze',
      })
      froze = true
    }
  }
  return { streak, froze }
}

export const useHabitStore = create<HabitState>()((set, get) => ({
  loaded: false,
  habits: [],
  checkins: [],
  streaks: {},
  proposals: {},

  async load() {
    const [habits, checkins] = await Promise.all([db.habits.toArray(), db.checkins.toArray()])
    habits.sort(byOrder)
    const entriesByHabit = groupCheckinEntries(checkins)
    const streaks: Record<string, StreakResult> = {}
    const proposals: Record<string, Exclude<LevelSuggestion, null>> = {}
    const date = today()
    let anyFroze = false

    for (const habit of habits) {
      const entries = entriesByHabit.get(habit.id) ?? []
      const { streak, froze } = await syncHabit(habit, entries)
      if (froze) anyFroze = true
      streaks[habit.id] = streak
      const suggestion = suggestionFor(habit, entries, streak, date)
      if (suggestion && !habit.archived) proposals[habit.id] = suggestion
    }

    const fresh = anyFroze ? await db.checkins.toArray() : checkins
    set({ habits, checkins: fresh, streaks, proposals, loaded: true })
  },

  async addFromCatalog(catalogId, days = [1, 2, 3, 4, 5, 6, 7]) {
    const item = await db.catalog.get(catalogId)
    if (!item) throw new Error(`catalog: no habit "${catalogId}"`)
    const date = today()
    const habit: Habit = {
      id: newId(),
      catalogId: item.id,
      title: item.title,
      mini: item.mini,
      full: item.full,
      anchor: null,
      days,
      time: null,
      color: categoryColor(item.category),
      icon: item.icon,
      level: 0,
      progression: [...item.progression],
      identity: item.identity,
      place: null,
      fallback: null,
      allowance: null,
      contractSigned: null,
      createdAt: date,
      levelChangedAt: null,
      archived: false,
    }
    return commitNewHabit(habit)
  },

  async addCustom(input) {
    const date = today()
    const progression = input.progression && input.progression.length > 0 ? [...input.progression] : [input.mini, input.full]
    const habit: Habit = {
      id: newId(),
      catalogId: input.catalogId ?? null,
      title: input.title,
      mini: input.mini,
      full: input.full,
      anchor: input.anchor ?? null,
      days: input.days,
      time: input.time ?? null,
      color: input.color,
      icon: input.icon,
      level: Math.min(progression.length - 1, Math.max(0, input.level ?? 0)),
      progression,
      identity: input.identity ?? null,
      place: input.place ?? null,
      fallback: input.fallback ?? null,
      allowance: input.allowance ?? null,
      targetCount: input.targetCount && input.targetCount >= 2 ? Math.round(input.targetCount) : null,
      unit: input.unit?.trim() || null,
      weeklyTarget: input.weeklyTarget && input.weeklyTarget >= 1 ? Math.round(input.weeklyTarget) : null,
      contractSigned: input.signature ?? null,
      createdAt: date,
      levelChangedAt: null,
      archived: false,
    }
    return commitNewHabit(habit)
  },

  async update(id, patch) {
    const habit = get().habits.find((h) => h.id === id)
    if (!habit) return
    const updated = await db.transaction('rw', db.habits, async () => {
      const current = (await db.habits.get(id)) ?? habit
      const daysChanged = patch.days !== undefined && patch.days.join() !== current.days.join()
      const next: Habit = {
        ...current,
        ...patch,
        id,
        ...(daysChanged && patch.scheduleChangedAt === undefined ? { scheduleChangedAt: today() } : {}),
      }
      await db.habits.put(next)
      return next
    })
    set({ habits: get().habits.map((h) => (h.id === id ? updated : h)) })
    // От расписания и уровня зависят серия и предложения.
    const scheduleChanged =
      updated.days.join() !== habit.days.join() ||
      (updated.weeklyTarget ?? null) !== (habit.weeklyTarget ?? null) ||
      updated.level !== habit.level
    if (scheduleChanged) await recompute(updated, today())
  },

  async toggleCheckin(habitId) {
    const habit = get().habits.find((h) => h.id === habitId)
    if (!habit) return
    const date = today()
    const existing = await db.checkins.where('[habitId+date]').equals([habitId, date]).first()
    const wasDone = existing !== undefined && (existing.status === 'done' || existing.status === 'mini')

    if (wasDone) {
      await db.checkins.delete(existing.id)
    } else {
      await writeCheckin(habitId, date, 'done')
    }
    await recompute(habit, date)
    // Награда — только за отметку, а не за её снятие.
    if (!wasDone) await afterPaint(() => afterCheckin(date))
  },

  async mark(habitId, status, forDate) {
    const habit = get().habits.find((h) => h.id === habitId)
    if (!habit) return
    const currentToday = today()
    const date = forDate && isValidDate(forDate) && forDate <= currentToday ? forDate : currentToday
    if (date < currentToday) {
      const availableSince = habit.restoredAt && habit.restoredAt > habit.createdAt ? habit.restoredAt : habit.createdAt
      if (availableSince > date) return
    }
    if (status === 'freeze' && !(get().streaks[habitId]?.freezeAvailable ?? true)) return
    await writeCheckin(habitId, date, status)
    await recompute(habit, currentToday)
    if (status === 'done' || status === 'mini') {
      if (date === currentToday) await afterPaint(() => afterCheckin(currentToday))
      else await useProfileStore.getState().grantAchievements()
    }
  },

  async bumpCount(habitId, forDate) {
    const habit = get().habits.find((h) => h.id === habitId)
    const target = habit?.targetCount ?? 0
    if (!habit || target < 2) return
    const currentToday = today()
    const date = forDate && isValidDate(forDate) && forDate <= currentToday ? forDate : currentToday
    if (date < currentToday) {
      const availableSince = habit.restoredAt && habit.restoredAt > habit.createdAt ? habit.restoredAt : habit.createdAt
      if (availableSince > date) return
    }
    // Чтение и запись — одной транзакцией: быстрые касания подряд не теряются.
    const { prev, next } = await db.transaction('rw', db.checkins, async () => {
      const existing = await db.checkins.where('[habitId+date]').equals([habitId, date]).first()
      const before = existing?.count ?? (existing && (existing.status === 'done' || existing.status === 'mini') ? target : 0)
      const after = Math.min(target, before + 1)
      const status: CheckinStatus = after >= target ? 'done' : 'progress'
      await db.checkins.put({ id: existing?.id ?? checkinId(habitId, date), habitId, date, status, count: after })
      return { prev: before, next: after }
    })
    await recompute(habit, currentToday)
    // Награда — только в момент достижения цели дня, а не на каждом шаге.
    if (next >= target && prev < target) {
      if (date === currentToday) await afterPaint(() => afterCheckin(currentToday))
      else await useProfileStore.getState().grantAchievements()
    }
  },

  async markYesterday(habitId) {
    const habit = get().habits.find((h) => h.id === habitId)
    if (!habit) return
    const date = today()
    const yesterday = addDays(date, -1)
    // Дни до создания привычки и до возврата из архива не считаются пропущенными (Z6).
    const availableSince = habit.restoredAt && habit.restoredAt > habit.createdAt ? habit.restoredAt : habit.createdAt
    if (availableSince > yesterday) return
    // Заменяет автоматическую заморозку или пропуск: движок пересчитает серию, заморозка недели вернётся.
    await writeCheckin(habitId, yesterday, 'done')
    await recompute(habit, date)
    await useProfileStore.getState().grantAchievements()
  },

  async acceptProposal(habitId) {
    const habit = get().habits.find((h) => h.id === habitId)
    const action = get().proposals[habitId]
    if (!habit || !action) return
    const date = today()
    const level = action === 'up' ? habit.level + 1 : habit.level - 1
    const levelUps = (habit.levelUps ?? 0) + (action === 'up' ? 1 : 0)
    const updated: Habit = { ...habit, level, levelChangedAt: date, levelUps }
    await db.habits.put(updated)
    const proposals = { ...get().proposals }
    delete proposals[habitId]
    set({ habits: get().habits.map((h) => (h.id === habitId ? updated : h)), proposals })

    if (action === 'up') await useProfileStore.getState().grantAchievements()
  },

  async declineProposal(habitId) {
    // «Позже» запоминается в базе: следующее предложение — после новых 7 «сделано» / 2 пропусков.
    const proposals = { ...get().proposals }
    delete proposals[habitId]
    set({ proposals })
    const habit = get().habits.find((h) => h.id === habitId)
    if (!habit) return
    const updated: Habit = { ...habit, proposalSnoozedAt: today() }
    await db.habits.put(updated)
    set({ habits: get().habits.map((h) => (h.id === habitId ? updated : h)) })
  },

  async restoreToday(habitId, checkin) {
    const habit = get().habits.find((h) => h.id === habitId)
    if (!habit) return
    if (!checkin) return get().clearToday(habitId)
    await db.checkins.put(checkin)
    await recompute(habit, today())
  },

  async clearToday(habitId) {
    const habit = get().habits.find((h) => h.id === habitId)
    if (!habit) return
    const date = today()
    const existing = await db.checkins.where('[habitId+date]').equals([habitId, date]).first()
    if (!existing) return
    await db.checkins.delete(existing.id)
    await recompute(habit, date)
  },

  async archive(habitId) {
    const habit = get().habits.find((h) => h.id === habitId)
    if (!habit) return
    const updated = { ...habit, archived: true, archivedAt: today() }
    await db.habits.put(updated)
    const proposals = { ...get().proposals }
    delete proposals[habitId]
    set({ habits: get().habits.map((h) => (h.id === habitId ? updated : h)), proposals })
    useUiStore.getState().toast(ru.path.archived, { label: ru.common.undo, run: () => void get().restore(habitId) })
  },

  async removeForever(habitId) {
    // Привычка и все её отметки — одной транзакцией; при синхронизации удаление уйдёт на все устройства.
    await db.transaction('rw', [db.habits, db.checkins], async () => {
      await db.habits.delete(habitId)
      await db.checkins.where('habitId').equals(habitId).delete()
    })
    const proposals = { ...get().proposals }
    delete proposals[habitId]
    set({
      habits: get().habits.filter((h) => h.id !== habitId),
      checkins: get().checkins.filter((c) => c.habitId !== habitId),
      proposals,
    })
  },

  async restore(habitId) {
    const habit = get().habits.find((h) => h.id === habitId)
    if (!habit) return
    const date = today()
    const yesterday = addDays(date, -1)
    const pausedPeriods = [...(habit.pausedPeriods ?? [])]
    if (habit.archivedAt && habit.archivedAt <= yesterday) {
      pausedPeriods.push({ from: habit.archivedAt, to: yesterday })
    }
    // Возвращённая привычка — в конец списка (новый порядок).
    const sortOrder = get().habits.reduce((m, h) => Math.max(m, h.sortOrder ?? 0), 0) + 1
    await db.habits.put({
      ...habit,
      archived: false,
      archivedAt: null,
      restoredAt: date,
      pausedPeriods,
      sortOrder,
    })
    // Пока привычка была в архиве, дни могли пройти — пересчитываем серии.
    await get().load()
  },

  async reorder(ids) {
    const order = new Map(ids.map((id, i) => [id, i]))
    const updated = get().habits.map((h) => (order.has(h.id) ? { ...h, sortOrder: order.get(h.id) } : h))
    // Полные записи (put) — чтобы учёт изменений и очередь синхронизации отработали в одной транзакции.
    await db.transaction('rw', db.habits, async () => {
      for (const h of updated) {
        if (order.has(h.id)) await db.habits.put(h)
      }
    })
    set({ habits: updated.sort(byOrder) })
  },
}))

/** Пересчёт серии и предложения уровня одной привычки после изменения отметки. */
async function recompute(habit: Habit, date: string): Promise<void> {
  const store = useHabitStore.getState()
  let habitRows = await db.checkins.where('habitId').equals(habit.id).toArray()
  const entries: CheckinEntry[] = habitRows.map((c) => ({ date: c.date, status: c.status }))
  const { streak, froze } = await syncHabit(habit, entries)
  if (froze) {
    habitRows = await db.checkins.where('habitId').equals(habit.id).toArray()
  }
  const suggestion = suggestionFor(habit, entries, streak, date)
  const latestStore = useHabitStore.getState()
  const proposals = { ...latestStore.proposals }
  if (suggestion && !habit.archived) proposals[habit.id] = suggestion
  else delete proposals[habit.id]
  const nextCheckins = store.loaded
    ? [...latestStore.checkins.filter((c) => c.habitId !== habit.id), ...habitRows]
    : await db.checkins.toArray()
  useHabitStore.setState({
    checkins: nextCheckins,
    streaks: { ...latestStore.streaks, [habit.id]: streak },
    proposals,
  })
}

/**
 * После отметки: сюрприз и новые достижения.
 * [решение] Сюрприз — 1 из 4, не на двух отметках подряд и не чаще раза в день:
 * иначе вечер с пятью отметками превращается в салют.
 * lastSurpriseAt / lastRollWon — в deviceStore (Z3 аудит 2026-11-19).
 */
export async function afterCheckin(date: string): Promise<void> {
  const profile = useProfileStore.getState()
  const device = useDeviceStore.getState()

  const recoveryActive = useRecoveryStore.getState().plan.enabled
  const blocked = recoveryActive || device.lastRollWon === true || device.lastSurpriseAt === date
  const won = rollSurprise(Math.random, blocked)
  if (won) {
    device.setLastSurpriseAt(date)
    device.setLastRollWon(true)
    const quotes = ru.surprise.quotes
    useUiStore.getState().toast(quotes[Math.floor(Math.random() * quotes.length)])
    useUiStore.getState().celebrate()
  } else if (device.lastRollWon) {
    device.setLastRollWon(false)
  }

  await profile.grantAchievements()
}
