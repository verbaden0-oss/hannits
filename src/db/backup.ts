/** Экспорт и импорт всех данных одним JSON-файлом с версией схемы (PLAN §6). */

import { db, SCHEMA_VERSION } from './schema'
import type {
  CaseFormulation,
  CatalogItem,
  Checkin,
  CoachMemoryRecord,
  Goal,
  Habit,
  LapseReview,
  Profile,
  RecoveryPlan,
  Reflection,
  RepCard,
  Session,
  Skill,
  Task,
  TherapySession,
  ThoughtRecord,
  UrgeEntry,
  UrgeRecord,
} from './types'
import { migrateStages } from './migrations'
import { isPrivateTable, type PrivateTable } from './changeTracking'
import { isDistortionId } from '../engine/coach/distortions'
import { isValidDate } from '../engine/dates'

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
    /** Нет в копиях версий < 4 — для схемы >= 4 списки обязательны. */
    tasks?: unknown[]
    goals?: unknown[]
    /** Нет в копиях версий < 5 — при чтении подставляется пустой список. */
    coachMemory?: CoachMemoryRecord[]
  }
  /** Локальные записи восстановления для резервной копии; поле отсутствует в старых файлах. */
  privateData?: {
    version: 1
    recoveryPlan: RecoveryPlan[]
    lapseReviews: LapseReview[]
    thoughtRecords: ThoughtRecord[]
    urges: UrgeEntry[]
    urgesLog?: UrgeRecord[]
    caseFormulation?: CaseFormulation[]
    therapySessions?: TherapySession[]
  }
}

/** Полный снимок базы. */
export async function exportBackup(urges: UrgeEntry[] = []): Promise<Backup> {
  const [catalog, habits, checkins, skills, sessions, cards, reflections, profile, tasks, goals, coachMemory, recoveryPlan, lapseReviews, thoughtRecords, urgesLog, caseFormulation, therapySessions] = await db.transaction('r', [
    db.catalog, db.habits, db.checkins, db.skills, db.sessions, db.cards, db.reflections, db.profile,
    db.tasks, db.goals, db.coachMemory, db.recoveryPlan, db.lapseReviews, db.thoughtRecords, db.urgesLog,
    db.caseFormulation, db.therapySessions,
  ], () => Promise.all([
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
    db.coachMemory.toArray(),
    db.recoveryPlan.toArray(),
    db.lapseReviews.toArray(),
    db.thoughtRecords.toArray(),
    db.urgesLog.toArray(),
    db.caseFormulation.toArray(),
    db.therapySessions.toArray(),
  ]))
  return {
    app: 'stride',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: { catalog, habits, checkins, skills, sessions, cards, reflections, profile, tasks, goals, coachMemory },
    privateData: {
      version: 1,
      recoveryPlan,
      lapseReviews,
      thoughtRecords,
      urges: urges.slice(0, 30),
      ...(urgesLog.length > 0 ? { urgesLog } : {}),
      ...(caseFormulation.length > 0 ? { caseFormulation } : {}),
      ...(therapySessions.length > 0 ? { therapySessions } : {}),
    },
  }
}

type Rec = Record<string, unknown>

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const str = (v: unknown) => typeof v === 'string'
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const scale1to5 = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5
const strOrNull = (v: unknown) => v === null || typeof v === 'string'
const strArr = (v: unknown) => Array.isArray(v) && v.every(str)
const dayArr = (v: unknown) => Array.isArray(v) && v.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)
const date = (v: unknown): v is string => typeof v === 'string' && isValidDate(v)
const dateOrNull = (v: unknown) => v === null || date(v)
const numOrNull = (v: unknown) => v === null || num(v)
const STATUSES: readonly unknown[] = ['done', 'mini', 'miss', 'freeze', 'progress']
const TASK_STATUSES: readonly unknown[] = ['open', 'done', 'cancelled']
const TASK_REPEATS: readonly unknown[] = ['none', 'daily', 'weekdays', 'weekly']
const GOAL_STATUSES: readonly unknown[] = ['active', 'done', 'paused']
const PRACTICES: readonly unknown[] = [
  'halt',
  'urge',
  'thought',
  'lapse',
  'safety',
  'cognitiveDistortions',
  'casinoDeconstructor',
  'logicTrainer',
]
const MOTIVATION_NEXT_STEPS: readonly unknown[] = [
  'casinoDeconstructor',
  'cognitiveDistortions',
  'thought',
  'halt',
  'task',
  'none',
]
const MOTIVATION_FOLLOW_UPS: readonly unknown[] = ['done', 'partial', 'notNow']
const stringList = (value: unknown) => Array.isArray(value) && value.every(str)
const uniqueIds = (rows: unknown[]) => {
  const ids = rows.map((row) => isRecord(row) && str(row.id) ? row.id : null)
  return ids.every((id): id is string => id !== null) && new Set(ids).size === ids.length
}

function validMotivationSessions(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > 100) return false
  const boundedText = (text: unknown, max: number) =>
    typeof text === 'string' && text.length <= max
  return value.every((entry) =>
    isRecord(entry) &&
    str(entry.id) &&
    date(entry.date) &&
    typeof entry.createdAt === 'string' &&
    Number.isFinite(Date.parse(entry.createdAt)) &&
    boundedText(entry.focus, 160) &&
    boundedText(entry.whatItGives, 240) &&
    boundedText(entry.whatItCosts, 240) &&
    (entry.importance === null || (Number.isInteger(entry.importance) && (entry.importance as number) >= 0 && (entry.importance as number) <= 10)) &&
    boundedText(entry.importanceReason, 200) &&
    (entry.confidence === null || (Number.isInteger(entry.confidence) && (entry.confidence as number) >= 0 && (entry.confidence as number) <= 10)) &&
    boundedText(entry.confidenceSupport, 200) &&
    (entry.value === null || boundedText(entry.value, 120)) &&
    MOTIVATION_NEXT_STEPS.includes(entry.nextStep) &&
    boundedText(entry.nextStepText, 160) &&
    (entry.nextStep !== 'task' || (typeof entry.nextStepText === 'string' && entry.nextStepText.trim().length > 0)) &&
    (entry.followUp === null || MOTIVATION_FOLLOW_UPS.includes(entry.followUp)),
  ) && uniqueIds(value)
}

function validPrivateData(value: unknown): value is NonNullable<Backup['privateData']> {
  if (!isRecord(value) || value.version !== 1) return false
  const { recoveryPlan, lapseReviews, thoughtRecords, urges } = value
  if (!Array.isArray(recoveryPlan) || recoveryPlan.length > 1 ||
      !recoveryPlan.every((row) => isRecord(row) &&
        row.id === 'me' && typeof row.enabled === 'boolean' && dateOrNull(row.startedAt) &&
        stringList(row.relapses) && row.relapses.every(date) &&
        numOrNull(row.dailySpend) && str(row.currency) &&
        stringList(row.values) && stringList(row.warningSigns) &&
        stringList(row.triggers) && stringList(row.barriers) &&
        (row.practiceHistory === undefined || (
          Array.isArray(row.practiceHistory) &&
          row.practiceHistory.length <= 200 &&
          row.practiceHistory.every((entry) => isRecord(entry) &&
            str(entry.id) && PRACTICES.includes(entry.practiceKey) &&
            date(entry.date) && str(entry.completedAt) &&
            Number.isFinite(Date.parse(entry.completedAt))) &&
          uniqueIds(row.practiceHistory)
        )) &&
        (row.supportContact === undefined || row.supportContact === null || (
          isRecord(row.supportContact) &&
          str(row.supportContact.name) && (row.supportContact.name as string).length <= 60 &&
          str(row.supportContact.phone) && (row.supportContact.phone as string).length <= 30
        )) &&
        (row.copingCards === undefined || (
          Array.isArray(row.copingCards) &&
          row.copingCards.length <= 100 &&
          row.copingCards.every((card) => isRecord(card) &&
            str(card.id) && str(card.title) && str(card.trigger) &&
            str(card.thought) && str(card.action) && str(card.color) &&
            str(card.icon) && (card.source === 'user' || card.source === 'coach') &&
            date(card.createdAt) && date(card.updatedAt)) &&
          uniqueIds(row.copingCards)
        )) &&
        (row.motivationSessions === undefined || validMotivationSessions(row.motivationSessions)) &&
        (row.updatedAt === undefined || num(row.updatedAt)))) return false
  if (!Array.isArray(lapseReviews) || !lapseReviews.every((row) => isRecord(row) &&
      str(row.id) && date(row.date) && str(row.whatHappened) &&
      stringList(row.triggers) && stringList(row.thoughts) && stringList(row.feelings) &&
      stringList(row.whatHelped) && str(row.nextTime) && date(row.createdAt) &&
      (row.chain === undefined || stringList(row.chain)) &&
      (row.breakPoint === undefined || str(row.breakPoint)) &&
      (row.episodeType === undefined || row.episodeType === 'slip' || row.episodeType === 'binge') &&
      (row.aveChecked === undefined || typeof row.aveChecked === 'boolean')) || !uniqueIds(lapseReviews)) return false
  if (!Array.isArray(thoughtRecords) || !thoughtRecords.every((row) => isRecord(row) &&
      str(row.id) && date(row.date) && str(row.situation) &&
      str(row.automaticThought) && str(row.emotions) && str(row.evidenceFor) &&
      str(row.evidenceAgainst) && str(row.balancedThought) && str(row.action) &&
      date(row.createdAt) &&
      (row.distortions === undefined || (
        Array.isArray(row.distortions) &&
        row.distortions.length <= 15 &&
        row.distortions.every(isDistortionId)
      )) &&
      (row.payoff === undefined || (str(row.payoff) && (row.payoff as string).length <= 500)) &&
      (row.aiAssisted === undefined || typeof row.aiAssisted === 'boolean') &&
      (row.convictionBefore === undefined || num(row.convictionBefore)) &&
      (row.convictionAfter === undefined || num(row.convictionAfter)) &&
      (row.emotionIntensityBefore === undefined || num(row.emotionIntensityBefore)) &&
      (row.emotionIntensityAfter === undefined || num(row.emotionIntensityAfter))) || !uniqueIds(thoughtRecords)) return false
  const validUrgeRow = (row: unknown) => isRecord(row) &&
    date(row.date) && str(row.urge) && num(row.intensity) && Number(row.intensity) >= 1 && Number(row.intensity) <= 10 &&
    strOrNull(row.emotion) &&
    (row.at === undefined || (str(row.at) && Number.isFinite(Date.parse(row.at)))) &&
    (row.hour === undefined || (Number.isInteger(row.hour) && Number(row.hour) >= 0 && Number(row.hour) <= 23))
  if (!Array.isArray(urges) || urges.length > 30 || !urges.every(validUrgeRow)) return false
  if (value.urgesLog !== undefined && (!Array.isArray(value.urgesLog) || value.urgesLog.length > 1000 || !value.urgesLog.every((row) => validUrgeRow(row) && isRecord(row) && str(row.id)) || !uniqueIds(value.urgesLog))) return false
  if (value.caseFormulation !== undefined && (!Array.isArray(value.caseFormulation) || value.caseFormulation.length > 1 || !value.caseFormulation.every((row) => isRecord(row) && row.id === 'me' && str(row.stageOfChange) && Array.isArray(row.coreBeliefs) && Array.isArray(row.intermediateRules) && Array.isArray(row.activeModes) && str(row.updatedAt)))) return false
  if (value.therapySessions !== undefined && (!Array.isArray(value.therapySessions) || value.therapySessions.length > 500 || !value.therapySessions.every((row) => isRecord(row) && str(row.id) && str(row.title) && str(row.mode) && str(row.startedAt) && str(row.updatedAt) && Array.isArray(row.turns)) || !uniqueIds(value.therapySessions))) return false
  return true
}

/** Минимальная форма каждой записи: без этих полей экраны упадут на рендере. */
function validMemory(row: Rec): boolean {
  const { id, data } = row
  if (!str(id) || !id || !('data' in row)) return false
  if (id === 'notes' || id === 'chatTurns') {
    return Array.isArray(data) && data.every(item => isRecord(item) && str(item.id) && str(item.text) &&
      (id === 'notes' ? str(item.category) : item.role === 'user' || item.role === 'assistant'))
  }
  if (id === 'mutedAuto') return strArr(data)
  if (id === 'history') return isRecord(data) && strArr(data.acceptedKinds) && strArr(data.dismissedKinds)
  if (id === 'dismissed' || id === 'applied') return isRecord(data) && Object.values(data).every(num)
  return true
}

// Each memory row can hold many independent entries. Keep local-only items on merge.
function mergeMemory(local: CoachMemoryRecord | undefined, incoming: CoachMemoryRecord): CoachMemoryRecord {
  const prev = local?.data
  const { id, data } = incoming
  if (Array.isArray(prev) && Array.isArray(data)) {
    if (id === 'mutedAuto') return { ...incoming, data: [...new Set([...prev, ...data])] }
    if (id === 'notes' || id === 'chatTurns') {
      const entries = new Map<string, Rec>()
      for (const item of [...prev, ...data]) {
        if (isRecord(item) && typeof item.id === 'string') entries.set(item.id, item)
      }
      return { ...incoming, data: [...entries.values()] }
    }
  }
  if (isRecord(prev) && isRecord(data)) {
    if (id === 'dismissed' || id === 'applied') return { ...incoming, data: { ...prev, ...data } }
    if (id === 'history') {
      const combine = (key: string) => {
        const old = prev[key], next = data[key]
        return [...new Set([...(Array.isArray(next) ? next : []), ...(Array.isArray(old) ? old : [])])]
      }
      return { ...incoming, data: { ...data, acceptedKinds: combine('acceptedKinds'), dismissedKinds: combine('dismissedKinds') } }
    }
  }
  return incoming
}

const shape: Record<keyof Backup['data'], (r: Rec) => boolean> = {
  catalog: (r) => str(r.id) && str(r.title) && str(r.icon) && strArr(r.progression),
  habits: (r) =>
    str(r.id) && str(r.title) && str(r.mini) && dayArr(r.days) && strArr(r.progression) && num(r.level) &&
    date(r.createdAt) && typeof r.archived === 'boolean' && strOrNull(r.time) &&
    (r.targetCount === undefined || r.targetCount === null || (Number.isInteger(r.targetCount) && (r.targetCount as number) >= 1)),
  checkins: (r) =>
    str(r.id) && str(r.habitId) && date(r.date) && STATUSES.includes(r.status) &&
    (r.count === undefined || (Number.isInteger(r.count) && (r.count as number) >= 0)),
  skills: (r) =>
    str(r.id) && str(r.title) && dayArr(r.days) && Array.isArray(r.stages) &&
    r.stages.every((s) => isRecord(s) && str(s.key) && num(s.minutes) && num(s.weeks) && num(s.targetSessions)) &&
    Number.isInteger(r.currentStage) && (r.currentStage as number) >= 0 && num(r.xp) && date(r.createdAt) &&
    (r.stageStartedAt === undefined || dateOrNull(r.stageStartedAt)) &&
    (r.stagePriorSessionIds === undefined || strArr(r.stagePriorSessionIds)),
  sessions: (r) =>
    str(r.id) && str(r.skillId) && date(r.date) &&
    num(r.minutes) && (r.minutes as number) > 0 &&
    num(r.rating) && (r.rating as number) >= 1 && (r.rating as number) <= 10 &&
    (r.stageIndex === undefined || (Number.isInteger(r.stageIndex) && (r.stageIndex as number) >= 0)),
  cards: (r) =>
    str(r.id) && str(r.skillId) && str(r.front) && str(r.back) &&
    num(r.intervalDays) && (r.intervalDays as number) >= 0 && date(r.dueDate) &&
    (r.createdAt === undefined || date(r.createdAt)),
  reflections: (r) =>
    date(r.date) && scale1to5(r.mood) &&
    (r.energy === undefined || scale1to5(r.energy)) &&
    (r.stress === undefined || scale1to5(r.stress)),
  profile: (r) =>
    r.id === 'me' &&
    isRecord(r.settings) &&
    isRecord(r.achievements) &&
    (r.avatar === undefined ||
      r.avatar === null ||
      (str(r.avatar) && (r.avatar as string).startsWith('data:image/') && (r.avatar as string).length <= 120_000)),
  tasks: (r) =>
    str(r.id) && str(r.title) && TASK_STATUSES.includes(r.status) && num(r.priority) && TASK_REPEATS.includes(r.repeat) &&
    dateOrNull(r.date) && strOrNull(r.time) && numOrNull(r.durationMin) && strOrNull(r.goalId) && strOrNull(r.habitId) &&
    strOrNull(r.skillId) && (r.practiceKey === null || PRACTICES.includes(r.practiceKey)) && strOrNull(r.seriesId) &&
    typeof r.remind === 'boolean' && num(r.sortOrder) && date(r.createdAt),
  goals: (r) =>
    str(r.id) && str(r.title) && GOAL_STATUSES.includes(r.status) && dateOrNull(r.targetDate) && strOrNull(r.habitId) &&
    strOrNull(r.skillId) && Array.isArray(r.milestones) &&
    r.milestones.every((m) => isRecord(m) && str(m.id) && str(m.title) && typeof m.done === 'boolean') && date(r.createdAt),
  coachMemory: validMemory,
}

/** Почему файл копии не подошёл. Текст для человека — `ru.profile.importErrors[code]` (слой данных не знает текстов). */
export type BackupErrorCode = 'not-json' | 'not-object' | 'not-stride' | 'no-version' | 'newer-version' | 'no-data' | 'corrupt-table' | 'corrupt-private-data' | 'local-storage'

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
export function isValidRecord(table: keyof Backup['data'] | PrivateTable, value: unknown): boolean {
  if (!isRecord(value)) return false
  if (!isPrivateTable(table)) return shape[table](value)
  return validPrivateData({ version: 1, recoveryPlan: [], lapseReviews: [], thoughtRecords: [], urges: [], [table]: [value] })
}

function uniqueDates(rows: unknown[]): boolean {
  const dates = rows.map((row) => (isRecord(row) && str(row.date) ? row.date : null))
  return dates.every((d): d is string => d !== null) && new Set(dates).size === dates.length
}

function parseBackup(value: unknown): Backup {
  if (!isRecord(value)) throw new BackupError('not-object')
  if (value.app !== 'stride') throw new BackupError('not-stride')
  if (typeof value.schemaVersion !== 'number' || !Number.isInteger(value.schemaVersion) || value.schemaVersion < 1) {
    throw new BackupError('no-version')
  }
  if (value.schemaVersion > SCHEMA_VERSION) throw new BackupError('newer-version', String(value.schemaVersion))
  const rawData = value.data
  if (!isRecord(rawData)) throw new BackupError('no-data')
  const data: Rec = { ...rawData }
  // Копии старых версий: этапы навыков с русскими названиями → ключи.
  if (value.schemaVersion < 2 && Array.isArray(data.skills)) {
    data.skills = data.skills.map((s: unknown) => (isRecord(s) ? { ...s, stages: migrateStages(s.stages) } : s))
  }
  const keys = Object.keys(shape) as (keyof Backup['data'])[]
  for (const key of keys) {
    // Старые копии (< v4) не содержали «Плана» (задачи/цели); при схеме >= 4 эти таблицы обязательны.
    if ((key === 'tasks' || key === 'goals') && value.schemaVersion < 4 && data[key] === undefined) continue
    // Старые копии не содержат памяти. Явный пустой список очищает её при замене.
    if (key === 'coachMemory' && data[key] === undefined) continue
    const rows = data[key]
    if (!Array.isArray(rows) || !rows.every((r) => isRecord(r) && shape[key](r))) throw new BackupError('corrupt-table', key)
    const unique = key === 'reflections' ? uniqueDates(rows) : uniqueIds(rows)
    if (!unique) throw new BackupError('corrupt-table', key)
  }
  const skillIds = new Set((data.skills as Rec[]).map((s) => s.id as string))
  if (!(data.cards as Rec[]).every((c) => skillIds.has(c.skillId as string))) {
    throw new BackupError('corrupt-table', 'cards')
  }
  if (value.privateData !== undefined && !validPrivateData(value.privateData)) {
    throw new BackupError('corrupt-private-data')
  }
  // audit-allow: double-cast — каждая запись проверена по shape выше
  return { ...value, data } as unknown as Backup
}

/** Проверить полный файл до изменения локальных таблиц или журнала тяги. */
export function validateBackup(value: unknown): Backup {
  return parseBackup(value)
}

/**
 * Импорт копии в одной транзакции (при ошибке старые данные остаются).
 * - `replace` — синхронизируемые данные заменяются содержимым файла; локальные таблицы
 *   восстановления меняются только если файл содержит `privateData`;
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
  const data = backup.data as unknown as { habits: Habit[]; checkins: Checkin[]; skills: Skill[]; sessions: Session[]; cards: RepCard[]; reflections: Reflection[]; tasks?: Task[]; goals?: Goal[] }
  const apply = async () => {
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
    if (data.goals) await db.goals.bulkPut(data.goals)
    if (data.tasks) await db.tasks.bulkPut(data.tasks)
    for (const row of backup.data.coachMemory ?? []) {
      await db.coachMemory.put(mergeMemory(await db.coachMemory.get(row.id), row))
    }
    if (backup.privateData) {
      const privateData = backup.privateData
      await db.recoveryPlan.bulkPut(privateData.recoveryPlan)
      await db.lapseReviews.bulkPut(privateData.lapseReviews)
      await db.thoughtRecords.bulkPut(privateData.thoughtRecords)
      if (privateData.urgesLog?.length) await db.urgesLog.bulkPut(privateData.urgesLog)
      if (privateData.caseFormulation?.length) await db.caseFormulation.bulkPut(privateData.caseFormulation)
      if (privateData.therapySessions?.length) await db.therapySessions.bulkPut(privateData.therapySessions)
    }
  }
  if (backup.privateData) {
    await db.transaction('rw', [db.habits, db.checkins, db.skills, db.sessions, db.cards, db.reflections, db.tasks, db.goals, db.coachMemory, db.recoveryPlan, db.lapseReviews, db.thoughtRecords, db.urgesLog, db.caseFormulation, db.therapySessions], apply)
  } else {
    await db.transaction('rw', [db.habits, db.checkins, db.skills, db.sessions, db.cards, db.reflections, db.tasks, db.goals, db.coachMemory], apply)
  }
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
    tasks?: Task[]
    goals?: Goal[]
  }
  const privateData = backup.privateData
  await db.transaction(
    'rw',
    [db.catalog, db.habits, db.checkins, db.skills, db.sessions, db.cards, db.reflections, db.profile, db.tasks, db.goals, db.coachMemory, db.recoveryPlan, db.lapseReviews, db.thoughtRecords, db.urgesLog, db.caseFormulation, db.therapySessions],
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
        ...(data.tasks !== undefined ? [db.tasks.clear()] : []),
        ...(data.goals !== undefined ? [db.goals.clear()] : []),
        ...(backup.data.coachMemory ? [db.coachMemory.clear()] : []),
        ...(privateData
          ? [db.recoveryPlan.clear(), db.lapseReviews.clear(), db.thoughtRecords.clear(), db.urgesLog.clear(), db.caseFormulation.clear(), db.therapySessions.clear()]
          : []),
      ])
      await db.catalog.bulkAdd(data.catalog)
      await db.habits.bulkAdd(data.habits)
      await db.checkins.bulkAdd(data.checkins)
      await db.skills.bulkAdd(data.skills)
      await db.sessions.bulkAdd(data.sessions)
      await db.cards.bulkAdd(data.cards)
      await db.reflections.bulkAdd(data.reflections)
      await db.profile.bulkAdd(data.profile)
      if (data.goals !== undefined) await db.goals.bulkAdd(data.goals)
      if (data.tasks !== undefined) await db.tasks.bulkAdd(data.tasks)
      if (backup.data.coachMemory) await db.coachMemory.bulkAdd(backup.data.coachMemory)
      if (privateData) {
        await db.recoveryPlan.bulkAdd(privateData.recoveryPlan)
        await db.lapseReviews.bulkAdd(privateData.lapseReviews)
        await db.thoughtRecords.bulkAdd(privateData.thoughtRecords)
        if (privateData.urgesLog?.length) await db.urgesLog.bulkAdd(privateData.urgesLog)
        if (privateData.caseFormulation?.length) await db.caseFormulation.bulkAdd(privateData.caseFormulation)
        if (privateData.therapySessions?.length) await db.therapySessions.bulkAdd(privateData.therapySessions)
      }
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
