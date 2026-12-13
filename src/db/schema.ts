import Dexie, { type EntityTable } from 'dexie'
import type {
  CaseFormulation,
  CatalogItem,
  Checkin,
  CoachMemoryRecord,
  Goal,
  Habit,
  LapseReview,
  PersonaClaim,
  Profile,
  RecoveryPlan,
  Reflection,
  RepCard,
  Session,
  Skill,
  Task,
  TherapySession,
  ThoughtRecord,
  UrgeRecord,
} from './types'
import { migrateStages } from './migrations'
import { changeTrackingMiddleware, type OutboxEntry, type SyncMeta } from './changeTracking'

export * from './types'

/** Версия схемы: каждое изменение — новая версия с upgrade, старые не редактируются (PLAN §6). */
export const SCHEMA_VERSION = 8

/**
 * База `stride`.
 * v1 — восемь таблиц из PLAN §6; `checkins` — уникальный `[habitId+date]`: одна отметка на привычку в день.
 * v2 — этапы навыков хранят ключ `key` вместо русского названия (тексты — в ru.ts).
 * v3 — синхронизация: очередь изменений `_outbox` и служебная `_sync` (changeTracking.ts).
 * v4 — «План»: задачи и цели (синхронизируются) и локальные таблицы восстановления.
 * v5 — добавлена таблица памяти ИИ Наставника. В SYNCED_TABLES входят привычки,
 * отметки, навыки, сессии, карточки, рефлексии, профиль, задачи, цели и coachMemory.
 * v6 — у рефлексий появились необязательные оценки энергии и стресса; старые записи остаются совместимыми.
 * v7 — журнал тяги, разбор случая и беседы с Наставником.
 * v8 — таблица `personaClaims`; личные таблицы «Опоры» и беседы вошли в SYNCED_TABLES
 * (список в src/db/changeTracking.ts — источник истины). Версию ниже 8 выпускать нельзя:
 * на устройствах с рабочей сборкой база уже открыта восьмой версией.
 */
export class StrideDB extends Dexie {
  catalog!: EntityTable<CatalogItem, 'id'>
  habits!: EntityTable<Habit, 'id'>
  checkins!: EntityTable<Checkin, 'id'>
  skills!: EntityTable<Skill, 'id'>
  sessions!: EntityTable<Session, 'id'>
  cards!: EntityTable<RepCard, 'id'>
  reflections!: EntityTable<Reflection, 'date'>
  profile!: EntityTable<Profile, 'id'>
  tasks!: EntityTable<Task, 'id'>
  goals!: EntityTable<Goal, 'id'>
  recoveryPlan!: EntityTable<RecoveryPlan, 'id'>
  lapseReviews!: EntityTable<LapseReview, 'id'>
  thoughtRecords!: EntityTable<ThoughtRecord, 'id'>
  urgesLog!: EntityTable<UrgeRecord, 'id'>
  caseFormulation!: EntityTable<CaseFormulation, 'id'>
  therapySessions!: EntityTable<TherapySession, 'id'>
  coachMemory!: EntityTable<CoachMemoryRecord, 'id'>
  personaClaims!: EntityTable<PersonaClaim, 'id'>
  _outbox!: EntityTable<OutboxEntry, 'key'>
  _sync!: EntityTable<SyncMeta, 'key'>

  constructor(name = 'stride') {
    super(name)
    this.version(1).stores({
      catalog: 'id, category',
      habits: 'id, archived, createdAt',
      checkins: 'id, &[habitId+date], date, habitId, status',
      skills: 'id, kind',
      sessions: 'id, skillId, date',
      cards: 'id, skillId, dueDate',
      reflections: 'date',
      profile: 'id',
    })
    this.version(2)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('skills')
          .toCollection()
          .modify((skill: { stages: unknown }) => {
            skill.stages = migrateStages(skill.stages)
          }),
      )
    this.version(3).stores({ _outbox: 'key, table', _sync: 'key' })
    this.version(4).stores({
      tasks: 'id, date, status, updatedAt, [date+status], goalId',
      goals: 'id, status, updatedAt',
      recoveryPlan: 'id',
      lapseReviews: 'id, date',
      thoughtRecords: 'id, date',
    })
    this.version(5).stores({
      coachMemory: 'id',
    })
    this.version(6)
      .stores({})
      .upgrade((tx) =>
        tx.table('reflections').toCollection().modify((reflection: Reflection) => {
          if (reflection.note === undefined) reflection.note = null
        }),
      )
    this.version(7).stores({
      urgesLog: 'id, date, intensity',
      caseFormulation: 'id',
      therapySessions: 'id, updatedAt, mode',
    })
    this.version(8).stores({ personaClaims: 'id, dimension, status, updatedAt' })
    this.use(changeTrackingMiddleware)
  }
}

/** Единственный экземпляр базы приложения. */
export const db = new StrideDB()
