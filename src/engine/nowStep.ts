/** Один следующий шаг для карточки «Сейчас» на «Сегодня». Чистая функция: время передаётся снаружи. */

export type NowStepKind = 'habit' | 'task' | 'practice' | 'reflection' | 'rest'

export interface NowStepCounter {
  count: number
  target: number
  unit: string | null
}

export interface NowStep {
  kind: NowStepKind
  id: string | null
  title: string
  /** Время «ЧЧ:ММ» или null, если оно не назначено. */
  at: string | null
  /** false — время ещё не подошло, это следующий шаг. */
  due: boolean
  /** Для привычки-счётчика — текущий прогресс за день. */
  counter?: NowStepCounter | null
}

export interface NowStepInput {
  hour: number
  habits: ReadonlyArray<{
    id: string
    title: string
    time: string | null
    done: boolean
    counter?: NowStepCounter | null
  }>
  tasks: ReadonlyArray<{ id: string; title: string; time: string | null }>
  practice: ReadonlyArray<{ id: string; title: string; done: boolean }>
  reflectionDone: boolean
}

const REFLECTION_HOUR = 20
/** При равном времени: сначала привычка, потом задача, потом практика. */
const KIND_ORDER = { habit: 0, task: 1, practice: 2 } as const

interface Candidate {
  kind: keyof typeof KIND_ORDER
  id: string
  title: string
  minutes: number | null
  at: string | null
  counter?: NowStepCounter | null
}

function toMinutes(time: string | null): number | null {
  const match = time === null ? null : /^(\d{2}):(\d{2})$/.exec(time)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours > 23 || minutes > 59 ? null : hours * 60 + minutes
}

function candidate(
  kind: Candidate['kind'],
  item: { id: string; title: string; counter?: NowStepCounter | null },
  time: string | null,
): Candidate {
  const minutes = toMinutes(time)
  return {
    kind,
    id: item.id,
    title: item.title,
    minutes,
    at: minutes === null ? null : time,
    ...(item.counter ? { counter: item.counter } : {}),
  }
}

/** Дела со временем — по порядку, затем всё без времени. */
function compare(a: Candidate, b: Candidate): number {
  if (a.minutes !== b.minutes) {
    if (a.minutes === null) return 1
    if (b.minutes === null) return -1
    return a.minutes - b.minutes
  }
  return KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
}

export function selectNowStep(input: NowStepInput): NowStep | null {
  const open = [
    ...input.habits.filter((h) => !h.done).map((h) => candidate('habit', h, h.time)),
    ...input.tasks.map((t) => candidate('task', t, t.time)),
    ...input.practice.filter((p) => !p.done).map((p) => candidate('practice', p, null)),
  ].sort(compare)
  const ready = open.find((c) => c.minutes === null || Math.floor(c.minutes / 60) <= input.hour)
  const next = ready ?? open[0]
  if (next) {
    return {
      kind: next.kind,
      id: next.id,
      title: next.title,
      at: next.at,
      due: ready !== undefined,
      ...(next.counter ? { counter: next.counter } : {}),
    }
  }
  if (input.hour >= REFLECTION_HOUR && !input.reflectionDone) return { kind: 'reflection', id: null, title: '', at: null, due: true }
  const hadPlans = input.habits.length + input.tasks.length + input.practice.length > 0 || input.reflectionDone
  return hadPlans ? { kind: 'rest', id: null, title: '', at: null, due: true } : null
}

/** Совет Наставника к шагу — только когда он про эту же привычку. */
export function nowStepReason(
  step: NowStep,
  coachText: string | null,
  action: { kind: string; habitId?: string } | null,
): string | null {
  const text = coachText?.trim()
  if (!text || !action || step.kind !== 'habit') return null
  if (action.kind !== 'miniHabit' && action.kind !== 'levelUp') return null
  return action.habitId === step.id ? text : null
}
