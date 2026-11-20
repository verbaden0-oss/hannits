/** Готовые данные экранов «Навыки» и «Навык»: экраны не фильтруют и не усредняют сами (PLAN §1). */

import { useMemo } from 'react'
import type { PlanStage, RepCard, Session, Skill } from '../db/types'
import { today } from '../engine/dates'
import { averageRating } from '../engine/plan'
import { useSkillStore } from './skills'

/** Опыт навыка — минуты всех его сессий. */
export function skillXp(sessions: readonly Session[], skillId: string): number {
  return sessions.reduce((sum, s) => (s.skillId === skillId ? sum + s.minutes : sum), 0)
}

export interface SkillListRow {
  skill: Skill
  /** Текущий этап; null — план пройден. */
  stage: PlanStage | null
  /** Сессий на текущем этапе. */
  done: number
  /** Карточек к повторению сегодня. */
  due: number
  /** Заполнение кольца этапа 0..1. */
  ratio: number
  /** Минуты практики за всё время. */
  xp: number
}

export function useSkillList(): SkillListRow[] {
  const skills = useSkillStore((s) => s.skills)
  const sessions = useSkillStore((s) => s.sessions)
  const cards = useSkillStore((s) => s.cards)
  return useMemo(() => {
    const date = today()
    return skills.map((skill) => {
      const stage = skill.stages[skill.currentStage] ?? null
      const started = skill.stageStartedAt ?? skill.createdAt
      const done = sessions.filter((s) => s.skillId === skill.id && s.date >= started).length
      const due = cards.filter((c) => c.skillId === skill.id && c.dueDate <= date).length
      return { skill, stage, done, due, ratio: stage ? Math.min(1, done / Math.max(1, stage.targetSessions)) : 1, xp: skillXp(sessions, skill.id) }
    })
  }, [skills, sessions, cards])
}

export interface DueCard {
  card: RepCard
  skillTitle: string
}

/** Карточки всех навыков, которые пора повторить сегодня (общая сессия повторения на «Сегодня»). */
export function useDueCards(): DueCard[] {
  const skills = useSkillStore((s) => s.skills)
  const cards = useSkillStore((s) => s.cards)
  return useMemo(() => {
    const date = today()
    const titles = new Map(skills.map((s) => [s.id, s.title]))
    return cards
      .filter((c) => c.dueDate <= date && titles.has(c.skillId))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((card) => ({ card, skillTitle: titles.get(card.skillId) ?? '' }))
  }, [skills, cards])
}

export interface SkillView {
  skill: Skill
  stage: PlanStage | null
  /** Опыт: минуты всех сессий. */
  xp: number
  /** Сессий на текущем этапе и их средняя самооценка. */
  stageSessions: number
  stageAvg: number
  /** История сессий, новые сверху. */
  history: Session[]
  /** Карточки к повторению сегодня и все карточки навыка. */
  due: RepCard[]
  cards: RepCard[]
}

export function useSkillView(id: string): SkillView | null {
  const skill = useSkillStore((s) => s.skills.find((k) => k.id === id))
  const sessions = useSkillStore((s) => s.sessions)
  const cards = useSkillStore((s) => s.cards)
  return useMemo(() => {
    if (!skill) return null
    const date = today()
    const started = skill.stageStartedAt ?? skill.createdAt
    const history = sessions.filter((s) => s.skillId === skill.id).sort((a, b) => b.date.localeCompare(a.date))
    const onStage = history.filter((s) => s.date >= started)
    const skillCards = cards.filter((c) => c.skillId === skill.id)
    return {
      skill,
      stage: skill.stages[skill.currentStage] ?? null,
      xp: skillXp(sessions, skill.id),
      stageSessions: onStage.length,
      stageAvg: averageRating(onStage.map((s) => s.rating)),
      history,
      due: skillCards.filter((c) => c.dueDate <= date),
      cards: skillCards,
    }
  }, [skill, sessions, cards])
}
