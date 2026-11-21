/**
 * «Наставник» — состояние. Собирает данные из хранилищ, прогоняет через движок (engine/coach)
 * и отдаёт готовую реплику дня и карточки-выводы. Экран ничего не считает (слой screens → state → engine).
 *
 * Языковой слой сейчас — встроенный движок: офлайн, без ключей и загрузок (см. renderLocal).
 *
 * АПГРЕЙД ДО ВНЕШНЕЙ МОДЕЛИ (когда понадобится):
 *   движок уже отдаёт структурированные сообщения (CoachMessage) — это готовый промпт.
 *   Чтобы включить внешнюю модель, добавить асинхронный провайдер, который шлёт эти сообщения
 *   (только агрегаты, без сырых записей) через PocketBase-прокси и возвращает текст, и переключить
 *   `provider` по настройке/ключу. UI уже потребляет готовый текст — менять его не придётся.
 */

import { useMemo } from 'react'
import { currentHour, today, diffDays, type Weekday } from '../engine/dates'
import {
  analyzeCoach,
  coachLine,
  coachMessages,
  pick,
  planCoach,
  TONE,
  type CoachInput,
  type CoachMessage,
  type CoachPlan,
  type CoachTone,
  type PacingSignals,
} from '../engine/coach'
import { ru } from '../content/ru'
import { useHabitStore } from './habits'
import { useSkillStore } from './skills'
import { useProfileStore } from './profile'
import { useRecoveryStore } from './recovery'
import { useTaskStore } from './tasks'
import { urgeLog } from './urges'

export interface CoachText {
  text: string
  tone: CoachTone
}

export interface CoachView {
  /** Реплика дня для «Сегодня» (null — пока сказать нечего). */
  line: CoachText | null
  /** До трёх выводов для блока «Наставник» на «Прогрессе». */
  cards: CoachText[]
  /** Детерминированный план Наставника V2. */
  plan: CoachPlan | null
}

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** Варианты формулировок для сообщения — из ru.coach (тексты только там). */
function variantsOf(m: CoachMessage): string[] {
  switch (m.kind) {
    case 'firstSteps':
      return ru.coach.firstSteps()
    case 'allDone':
      return ru.coach.allDone()
    case 'risk':
      return ru.coach.risk(m.title, m.streak)
    case 'starter':
      return ru.coach.starter(m.title)
    case 'autopilot':
      return ru.coach.autopilot(m.title)
    case 'struggling':
      return ru.coach.struggling(m.title)
    case 'bestDay':
      return ru.coach.bestDay(capitalize(ru.weekdaysLong[(m.weekday as Weekday) - 1]))
    case 'momentum':
      return m.delta > 0 ? ru.coach.momentumUp(m.delta) : m.delta < 0 ? ru.coach.momentumDown(-m.delta) : ru.coach.momentumSame()
    case 'moodPractice':
      return m.higher ? ru.coach.moodHigher() : ru.coach.moodLower()
    case 'care':
      return ru.coach.care()
    case 'reset':
      return ru.coach.reset()
    case 'pattern':
      return ru.coach.pattern(capitalize(ru.weekdaysLong[(m.weekday as Weekday) - 1]), m.misses, m.taskTitle)
    case 'identity':
      return ru.coach.identity(m.title, m.identity)
    case 'future':
      return ru.coach.future()
  }
}

/** Встроенный рендер: структурированное сообщение → человеческий текст. Здесь же — точка апгрейда до внешней модели. */
function renderLocal(m: CoachMessage, seed: number): CoachText {
  return { text: pick(variantsOf(m), seed), tone: TONE[m.kind] }
}

/** Готовая реплика дня и выводы Наставника. */
export function useCoach(): CoachView {
  const habits = useHabitStore((s) => s.habits)
  const checkins = useHabitStore((s) => s.checkins)
  const streaks = useHabitStore((s) => s.streaks)
  const sessions = useSkillStore((s) => s.sessions)
  const reflections = useProfileStore((s) => s.reflections)
  const recoveryPlan = useRecoveryStore((s) => s.plan)
  const reviews = useRecoveryStore((s) => s.reviews)
  const tasks = useTaskStore((s) => s.tasks)

  return useMemo(() => {
    const date = today()
    const input: CoachInput = {
      habits: habits.map((h) => ({
        id: h.id,
        title: h.title,
        // «N раз в неделю» не имеет фиксированных дней — исключаем из дневного анализа Наставника.
        days: h.weeklyTarget && h.weeklyTarget >= 1 ? [] : h.days,
        createdAt: h.createdAt,
        archived: h.archived,
        level: h.level,
        levels: h.progression.length,
        current: streaks[h.id]?.current ?? 0,
        paused: Boolean(streaks[h.id]?.paused),
        identity: h.identity ?? null,
      })),
      checkins: checkins.map((c) => ({ habitId: c.habitId, date: c.date, status: c.status })),
      sessions: sessions.map((s) => ({ date: s.date, minutes: s.minutes })),
      reflections: reflections.map((r) => ({ date: r.date, mood: r.mood })),
      tasks: tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, postponedCount: t.postponedCount })),
    }

    const urges = urgeLog()
    const pausedHabitsCount = habits.filter((h) => streaks[h.id]?.paused).length
    const lapses: string[] = [
      ...(recoveryPlan?.relapses ?? []),
      ...reviews.map((r) => r.date),
    ]

    const signals: PacingSignals = {
      recoveryEnabled: Boolean(recoveryPlan?.enabled),
      urges: urges.map((u) => ({ date: u.date, hour: u.hour ?? null, intensity: u.intensity })),
      lapses,
      moods: reflections.map((r) => ({ date: r.date, mood: r.mood })),
      pausedHabitsCount,
    }

    const facts = analyzeCoach(input, date)
    const seed = diffDays('2026-01-01', date)
    const hour = currentHour()

    const plan = planCoach({
      facts,
      signals,
      today: date,
      hour,
      tone: 'direct',
      seed,
    })

    const primary = plan?.message ?? coachLine(facts, seed, { evening: hour >= 18 })
    const line = primary ? renderLocal(primary, seed) : null

    // Карточки для «Прогресса»: разные выводы, у каждого своя формулировка (seed + индекс).
    const cards = coachMessages(facts)
      .filter((m) => m.kind !== 'firstSteps')
      .slice(0, 3)
      .map((m, i) => renderLocal(m, seed + i))

    return { line, cards, plan }
  }, [habits, checkins, streaks, sessions, reflections, recoveryPlan, reviews, tasks])
}
