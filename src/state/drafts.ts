/**
 * Черновики форм и сообщений (Дневник, Новая задача, чат с Наставником).
 * Хранятся локально под ключами `stride:draft:*`, поэтому автоматически очищаются
 * в `clearDeviceData()` при стирании данных устройства или смене аккаунта с заменой.
 */

import { create } from 'zustand'
import { ru } from '../content/ru'
import type { PracticeKey, TaskRepeat } from '../db/types'
import { isValidDate } from '../engine/dates'
import type { JournalScore } from './journal'
import { readJSON, readRaw, writeJSON, writeRaw } from './local'

export const COACH_DRAFT_KEY = 'stride:draft:coach'
export const JOURNAL_DRAFT_KEY = 'stride:draft:journal'
export const TASK_DRAFT_KEY = 'stride:draft:task'

export type JournalTemplateId = keyof typeof ru.journal.templates

const TEMPLATE_KEYS = Object.keys(ru.journal.templates) as JournalTemplateId[]
const TEMPLATE_TAGS = new Set<string>(TEMPLATE_KEYS.map((k) => ru.journal.templates[k].tag))
const TEMPLATE_PREFILLS = new Set<string>(TEMPLATE_KEYS.map((k) => ru.journal.templates[k].prefill))

const TASK_REPEATS: readonly TaskRepeat[] = ['none', 'daily', 'weekdays', 'weekly']
const TASK_PRIORITIES = ['1', '2', '3'] as const
const PRACTICE_KEYS: readonly PracticeKey[] = [
  'halt',
  'urge',
  'thought',
  'lapse',
  'safety',
  'cognitiveDistortions',
  'casinoDeconstructor',
  'logicTrainer',
]

export interface JournalFormDraft {
  date: string
  time: string
  title: string
  body: string
  mood: JournalScore | null
  energy: JournalScore | null
  stress: JournalScore | null
  tags: string[]
  tagDraft: string
  template: JournalTemplateId | null
}

export interface TaskFormDraft {
  title: string
  note: string
  date: string
  time: string
  remind: boolean
  duration: string
  priority: '1' | '2' | '3'
  repeat: TaskRepeat
  goalId: string
  habitId: string
  skillId: string
  practiceKey: PracticeKey | ''
}

function isJournalScoreOrNull(v: unknown): v is JournalScore | null {
  return v === null || v === 1 || v === 2 || v === 3 || v === 4 || v === 5
}

function isJournalTemplateOrNull(v: unknown): v is JournalTemplateId | null {
  return v === null || (typeof v === 'string' && TEMPLATE_KEYS.includes(v as JournalTemplateId))
}

function isJournalFormDraft(v: unknown): v is JournalFormDraft {
  if (typeof v !== 'object' || v === null) return false
  const d = v as Record<string, unknown>
  return (
    typeof d.date === 'string' &&
    isValidDate(d.date) &&
    typeof d.time === 'string' &&
    typeof d.title === 'string' &&
    typeof d.body === 'string' &&
    isJournalScoreOrNull(d.mood) &&
    isJournalScoreOrNull(d.energy) &&
    isJournalScoreOrNull(d.stress) &&
    Array.isArray(d.tags) &&
    d.tags.every((t) => typeof t === 'string') &&
    typeof d.tagDraft === 'string' &&
    isJournalTemplateOrNull(d.template)
  )
}

function isTaskFormDraft(v: unknown): v is TaskFormDraft {
  if (typeof v !== 'object' || v === null) return false
  const d = v as Record<string, unknown>
  return (
    typeof d.title === 'string' &&
    typeof d.note === 'string' &&
    typeof d.date === 'string' &&
    typeof d.time === 'string' &&
    typeof d.remind === 'boolean' &&
    typeof d.duration === 'string' &&
    typeof d.priority === 'string' &&
    (TASK_PRIORITIES as readonly string[]).includes(d.priority) &&
    typeof d.repeat === 'string' &&
    (TASK_REPEATS as readonly string[]).includes(d.repeat) &&
    typeof d.goalId === 'string' &&
    typeof d.habitId === 'string' &&
    typeof d.skillId === 'string' &&
    typeof d.practiceKey === 'string' &&
    (d.practiceKey === '' || (PRACTICE_KEYS as readonly string[]).includes(d.practiceKey))
  )
}

/** Есть ли в черновике записи осмысленный ввод человека (помимо пустой заготовки шаблона). */
export function hasJournalDraftContent(draft: Pick<JournalFormDraft, 'title' | 'body' | 'energy' | 'stress' | 'tags' | 'tagDraft'>): boolean {
  const untouchedBody = !draft.body.trim() || TEMPLATE_PREFILLS.has(draft.body)
  if (!untouchedBody) return true
  if (draft.title.trim().length > 0) return true
  if (draft.tagDraft.trim().length > 0) return true
  if (draft.energy !== null || draft.stress !== null) return true
  return draft.tags.some((t) => !TEMPLATE_TAGS.has(t))
}

export function readJournalDraft(): JournalFormDraft | null {
  const draft = readJSON(JOURNAL_DRAFT_KEY, isJournalFormDraft)
  return draft && hasJournalDraftContent(draft) ? draft : null
}

export function writeJournalDraft(draft: JournalFormDraft): void {
  if (!hasJournalDraftContent(draft)) {
    writeRaw(JOURNAL_DRAFT_KEY, null)
    return
  }
  writeJSON(JOURNAL_DRAFT_KEY, draft)
}

export function clearJournalDraft(): void {
  writeRaw(JOURNAL_DRAFT_KEY, null)
}

/** Есть ли в черновике новой задачи осмысленный ввод человека (не считая даты по умолчанию). */
export function hasTaskDraftContent(draft: TaskFormDraft): boolean {
  return (
    draft.title.trim().length > 0 ||
    draft.note.trim().length > 0 ||
    draft.time.length > 0 ||
    draft.duration.trim().length > 0 ||
    draft.priority !== '1' ||
    draft.repeat !== 'none' ||
    draft.habitId.length > 0 ||
    draft.skillId.length > 0 ||
    draft.practiceKey.length > 0
  )
}

export function readTaskDraft(): TaskFormDraft | null {
  const draft = readJSON(TASK_DRAFT_KEY, isTaskFormDraft)
  return draft && hasTaskDraftContent(draft) ? draft : null
}

export function writeTaskDraft(draft: TaskFormDraft): void {
  if (!hasTaskDraftContent(draft)) {
    writeRaw(TASK_DRAFT_KEY, null)
    return
  }
  writeJSON(TASK_DRAFT_KEY, draft)
}

export function clearTaskDraft(): void {
  writeRaw(TASK_DRAFT_KEY, null)
}

interface DraftStoreState {
  coachDraft: string
  setCoachDraft(value: string): void
  clearCoachDraftIfMatches(sentText: string): void
  reload(): void
}

function readInitialCoachDraft(): string {
  return readRaw(COACH_DRAFT_KEY) ?? ''
}

export const useDraftStore = create<DraftStoreState>()((set, get) => ({
  coachDraft: readInitialCoachDraft(),
  setCoachDraft(value) {
    writeRaw(COACH_DRAFT_KEY, value.length > 0 ? value : null)
    set({ coachDraft: value })
  },
  clearCoachDraftIfMatches(sentText) {
    if (get().coachDraft !== sentText) return
    writeRaw(COACH_DRAFT_KEY, null)
    set({ coachDraft: '' })
  },
  reload() {
    set({ coachDraft: readInitialCoachDraft() })
  },
}))
