/** Экспорт и импорт всех данных одним JSON-файлом с версией схемы (PLAN §6). */

import { db, SCHEMA_VERSION } from './schema'
import type { CatalogItem, Checkin, Goal, Habit, Profile, Reflection, RepCard, Session, Skill, Task } from './types'
import { migrateStages } from './migrations'

export interface Backup {
  app: 'stride'
  schemaVersion: number
  exportedAt: string
  data: {
    catalog: unknown[]
    habits: unknown[]
    checkins: unknown[]
    skills: unknown[]
    sessions: unknown[]
    cards: unknown[]
    reflections: unknown[]
    profile: unknown[]
    /** Нет в копиях версий < 4 — при чтении подставляется пустой список. */
    tasks: unknown[]
    goals: unknown[]
  }
}

/** Полный снимок базы. */
export async function exportBackup(): Promise<Backup> {
  const [catalog, habits, checkins, skills, sessions, cards, reflections, profile, tasks, goals] = await Promise.all([
    db.catalog.toArray(),
    db.habits.toArray(),
    db.checkins.toArray(),
    db.skills.toArray(),
    db.sessions.toArray(),
    db.cards.toArray(),
    db.reflections.toArray(),
    db.profile.toArray(),
    db.tasks.toArray(),
    db.goals.toArray(),
  ])
  return {
    app: 'stride',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: { catalog, habits, checkins, skills, sessions, cards, reflections, profile, tasks, goals },
  }
}

type Rec = Record<string, unknown>

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const str = (v: unknown) => typeof v === 'string'
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const strOrNull = (v: unknown) => v === null || typeof v === 'string'
const strArr = (v: unknown) => Array.isArray(v) && v.every(str)
const dayArr = (v: unknown) => Array.isArray(v) && v.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)
const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const dateOrNull = (v: unknown) => v === null || date(v)
const numOrNull = (v: unknown) => v === null || num(v)
const STATUSES: readonly unknown[] = ['done', 'mini', 'miss', 'freeze', 'progress']
const TASK_STATUSES: readonly unknown[] = ['open', 'done', 'cancelled']
const TASK_REPEATS: readonly unknown[] = ['none', 'daily', 'weekdays', 'weekly']
const GOAL_STATUSES: readonly unknown[] = ['active', 'done', 'paused']
const PRACTICES: readonly unknown[] = ['halt', 'urge', 'thought', 'lapse', 'safety']

/** Минимальная форма каждой записи: без этих полей экраны упадут на рендере. */
const shape: Record<keyof Backup['data'], (r: Rec) => boolean> = {
  catalog: (r) => str(r.id) && str(r.title) && str(r.icon) && strArr(r.progression),
  habits: (r) =>
    str(r.id) && str(r.title) && str(r.mini) && dayArr(r.days) && strArr(r.progression) && num(r.level) &&
    date(r.createdAt) && typeof r.archived === 'boolean' && strOrNull(r.time),
  checkins: (r) => str(r.id) && str(r.habitId) && date(r.date) && STATUSES.includes(r.status),
  skills: (r) =>
    str(r.id) && str(r.title) && dayArr(r.days) && Array.isArray(r.stages) &&
    r.stages.every((s) => isRecord(s) && str(s.key) && num(s.minutes) && num(s.weeks) && num(s.targetSessions)) &&
    num(r.currentStage) && num(r.xp) && date(r.createdAt),
  sessions: (r) => str(r.id) && str(r.skillId) && date(r.date) && num(r.minutes) && num(r.rating),
  cards: (r) => str(r.id) && str(r.skillId) && str(r.front) && str(r.back) && num(r.intervalDays) && date(r.dueDate),
  reflections: (r) => date(r.date) && num(r.mood),
  profile: (r) => r.id === 'me' && isRecord(r.settings) && isRecord(r.achievements),
  tasks: (r) =>
    str(r.id) && str(r.title) && TASK_STATUSES.includes(r.status) && num(r.priority) && TASK_REPEATS.includes(r.repeat) &&
    dateOrNull(r.date) && strOrNull(r.time) && numOrNull(r.durationMin) && strOrNull(r.goalId) && strOrNull(r.habitId) &&
    strOrNull(r.skillId) && (r.practiceKey === null || PRACTICES.includes(r.practiceKey)) && strOrNull(r.seriesId) &&
    typeof r.remind === 'boolean' && num(r.sortOrder) && date(r.createdAt),
  goals: (r) =>
    str(r.id) && str(r.title) && GOAL_STATUSES.includes(r.status) && dateOrNull(r.targetDate) && strOrNull(r.habitId) &&
    strOrNull(r.skillId) && Array.isArray(r.milestones) &&
    r.milestones.every((m) => isRecord(m) && str(m.id) && str(m.title) && typeof m.done === 'boolean') && date(r.createdAt),
}

/** Почему файл копии не подошёл. Текст для человека — `ru.profile.importErrors[code]` (слой данных не знает текстов). */
export type BackupErrorCode = 'not-json' | 'not-object' | 'not-stride' | 'no-version' | 'newer-version' | 'no-data' | 'corrupt-table'

export class BackupError extends Error {
  readonly code: BackupErrorCode
  /** Подробность для текста ошибки: имя таблицы или версия схемы. */
  readonly detail: string

  constructor(code: BackupErrorCode, detail = '') {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'BackupError'
    this.code = code
    this.detail = detail
  }
}

/** Подходит ли запись по форме для таблицы (импорт копии и данные с сервера). */
export function isValidRecord(table: keyof Backup['data'], value: unknown): boolean {
  return isRecord(value) && shape[table](value)
}

function parseBackup(value: unknown): Backup {
  if (!isRecord(value)) throw new BackupError('not-object')
  if (value.app !== 'stride') throw new BackupError('not-stride')
  if (typeof value.schemaVersion !== 'number') throw new BackupError('no-version')
  if (value.schemaVersion > SCHEMA_VERSION) throw new BackupError('newer-version', String(value.schemaVersion))
  const data = value.data
  if (!isRecord(data)) throw new BackupError('no-data')
  // Копии старых версий: этапы навыков с русскими названиями → ключи.
  if (value.schemaVersion < 2 && Array.isArray(data.skills)) {
    data.skills = data.skills.map((s: unknown) => (isRecord(s) ? { ...s, stages: migrateStages(s.stages) } : s))
  }
  // Копии версий < 4 не знают о «Плане»: это не повреждение, просто пустые списки.
  if (data.tasks === undefined) data.tasks = []
  if (data.goals === undefined) data.goals = []
  const keys = Object.keys(shape) as (keyof Backup['data'])[]
  for (const key of keys) {
    const rows = data[key]
    if (!Array.isArray(rows) || !rows.every((r) => isRecord(r) && shape[key](r))) throw new BackupError('corrupt-table', key)
  }
  // audit-allow: double-cast — каждая запись проверена по shape выше
  return value as unknown as Backup
}

/**
 * Импорт копии в одной транзакции (при ошибке старые данные остаются).
 * - `replace` — все данные заменяются содержимым файла (при синхронизации — на всех устройствах аккаунта);
 * - `merge` — записи из файла добавляются и обновляют совпадающие по id; ничего не удаляется,
 *   профиль и каталог остаются текущими.
 * Формы записей проверены в parseBackup, поэтому приведение к типам таблиц здесь обосновано.
 */
export async function importBackup(value: unknown, mode: 'replace' | 'merge' = 'replace'): Promise<void> {
  if (mode === 'merge') return mergeBackup(value)
  return replaceBackup(value)
}

async function mergeBackup(value: unknown): Promise<void> {
  const backup = parseBackup(value)
  // audit-allow: double-cast — формы записей проверены в parseBackup
  const data = backup.data as unknown as { habits: Habit[]; checkins: Checkin[]; skills: Skill[]; sessions: Session[]; cards: RepCard[]; reflections: Reflection[]; tasks: Task[]; goals: Goal[] }
  await db.transaction('rw', [db.habits, db.checkins, db.skills, db.sessions, db.cards, db.reflections, db.tasks, db.goals], async () => {
    await db.habits.bulkPut(data.habits)
    // Одна отметка на привычку в день: запись из файла заменяет существующую за тот же день.
    for (const c of data.checkins) {
      const clash = await db.checkins.where('[habitId+date]').equals([c.habitId, c.date]).first()
      if (clash && clash.id !== c.id) await db.checkins.delete(clash.id)
      await db.checkins.put(c)
    }
    await db.skills.bulkPut(data.skills)
    await db.sessions.bulkPut(data.sessions)
    await db.cards.bulkPut(data.cards)
    await db.reflections.bulkPut(data.reflections)
    await db.goals.bulkPut(data.goals)
    await db.tasks.bulkPut(data.tasks)
  })
}

async function replaceBackup(value: unknown): Promise<void> {
  const backup = parseBackup(value)
  // audit-allow: double-cast — формы записей проверены в parseBackup
  const data = backup.data as unknown as {
    catalog: CatalogItem[]
    habits: Habit[]
    checkins: Checkin[]
    skills: Skill[]
    sessions: Session[]
    cards: RepCard[]
    reflections: Reflection[]
    profile: Profile[]
    tasks: Task[]
    goals: Goal[]
  }
  await db.transaction(
    'rw',
    [db.catalog, db.habits, db.checkins, db.skills, db.sessions, db.cards, db.reflections, db.profile, db.tasks, db.goals],
    async () => {
      await Promise.all([
        db.catalog.clear(),
        db.habits.clear(),
        db.checkins.clear(),
        db.skills.clear(),
        db.sessions.clear(),
        db.cards.clear(),
        db.reflections.clear(),
        db.profile.clear(),
        db.tasks.clear(),
        db.goals.clear(),
      ])
      await db.catalog.bulkAdd(data.catalog)
      await db.habits.bulkAdd(data.habits)
      await db.checkins.bulkAdd(data.checkins)
      await db.skills.bulkAdd(data.skills)
      await db.sessions.bulkAdd(data.sessions)
      await db.cards.bulkAdd(data.cards)
      await db.reflections.bulkAdd(data.reflections)
      await db.profile.bulkAdd(data.profile)
      await db.goals.bulkAdd(data.goals)
      await db.tasks.bulkAdd(data.tasks)
    },
  )
}

/** Просим браузер не стирать данные (PLAN §6). */
export async function persistStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  try {
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
