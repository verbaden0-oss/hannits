import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Flame,
  Gamepad2,
  Pencil,
  Play,
  Snowflake,
  Target,
  Timer,
  Trash2,
} from 'lucide-react'
import { ru } from '../../content/ru'
import type { Goal } from '../../db/types'
import {
  Button,
  Card,
  ConfirmSheet,
  EntityTile,
  HabitIcon,
  Icon,
  SectionTitle,
  habitColor,
} from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { today } from '../../engine/dates'
import type { PlanSection } from '../../engine/agenda'
import { useDevelopmentLinks } from '../../state/development'
import { useGoalStore } from '../../state/goals'
import { useHabitStore } from '../../state/habits'
import { usePath } from '../../state/path'
import type { GoalView } from '../../state/planView'
import { useSkillList } from '../../state/skillViews'
import { useUiStore } from '../../state/ui'
import { HabitEditSheet } from '../today/HabitEditSheet'
import { HistoryDots } from '../today/HabitTile'
import { GoalSheet } from '../plan/GoalSheet'
import { generateHabitTileAdvice } from '../../engine/coach/tileAdvice'
import { requestTileAdvice } from '../../state/coachTileAdvice'
import { GoalCard } from './GoalCard'

/** Разделы «Цели», «Привычки» и «Навыки» внутри вкладки «План». */
export function PathSections({ section }: { section: Exclude<PlanSection, 'tasks'> }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const motionConfig = useMotion()
  const { habits, archived } = usePath()
  const allHabits = useHabitStore((state) => state.habits)
  const habitsLoaded = useHabitStore((state) => state.loaded)
  const skills = useSkillList()
  const links = useDevelopmentLinks()
  const allGoals = useGoalStore((state) => state.goals)
  const goalsLoaded = useGoalStore((state) => state.loaded)
  const setGoalStatus = useGoalStore((state) => state.setStatus)
  const archiveHabit = useHabitStore((state) => state.archive)
  const restoreHabit = useHabitStore((state) => state.restore)
  const removeHabitForever = useHabitStore((state) => state.removeForever)
  const toast = useUiStore((state) => state.toast)

  const [flippedGoalId, setFlippedGoalId] = useState<string | null>(null)
  const [showOtherGoals, setShowOtherGoals] = useState(false)
  const [showArchive, setShowArchive] = useState(false)
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null)
  const [removeHabitId, setRemoveHabitId] = useState<string | null>(null)
  const editingGoal = editingGoalId ? allGoals.find((goal) => goal.id === editingGoalId) ?? null : null

  // Прямое открытие редактора привычки или цели по ?habit=<id> / ?goal=<id> (например, по глазику из Чата).
  useEffect(() => {
    const habitId = searchParams.get('habit')
    const goalId = searchParams.get('goal')
    if (!habitId && !goalId) return
    if (habitId && !habitsLoaded) return
    if (goalId && !goalsLoaded) return

    if (habitId && allHabits.some((h) => h.id === habitId)) {
      setEditingHabitId(habitId)
    }
    if (goalId && allGoals.some((g) => g.id === goalId)) {
      setEditingGoalId(goalId)
      setGoalOpen(true)
    }
    const next = new URLSearchParams(searchParams)
    next.delete('habit')
    next.delete('goal')
    // Раздел закрепляем в адресе: без ссылки на запись «План» вернулся бы к задачам.
    next.set('tab', section)
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, allHabits, allGoals, habitsLoaded, goalsLoaded, section])

  const run = (promise: Promise<unknown>, done?: string) =>
    void promise.then(() => done && toast(done)).catch(() => toast(ru.common.saveError))

  const openGoal = (goal: Goal | null) => {
    setEditingGoalId(goal?.id ?? null)
    setGoalOpen(true)
  }

  const openNext = (view: GoalView) => {
    if (view.next?.kind === 'task') {
      const date = view.next.task.date ?? today()
      navigate(`/plan?goal=${encodeURIComponent(view.goal.id)}&date=${date}`)
      return
    }
    openGoal(view.goal)
  }

  const toggleGoalFlip = (goalId: string) => {
    setFlippedGoalId((current) => (current === goalId ? null : goalId))
  }

  const renderGoalTile = (view: GoalView, index: number) => (
    <GoalCard
      key={view.goal.id}
      view={view}
      tone={index % 2 === 0 ? 'green' : 'blue'}
      expanded={flippedGoalId === view.goal.id}
      wide
      onExpand={() => toggleGoalFlip(view.goal.id)}
      habit={links.goalHabits[view.goal.id] ?? null}
      skill={links.goalSkills[view.goal.id] ?? null}
      onEdit={() => openGoal(view.goal)}
      onStatus={(status) => {
        if (status === 'paused') setShowOtherGoals(true)
        run(setGoalStatus(view.goal.id, status), ru.plan.goal.saved)
      }}
      onOpenHabit={() => {
        const habit = links.goalHabits[view.goal.id]
        if (habit) setEditingHabitId(habit.id)
      }}
      onOpenSkill={() => {
        const skill = links.goalSkills[view.goal.id]
        if (skill) navigate(`/skill/${skill.skill.id}`)
      }}
      onOpenNext={() => openNext(view)}
    />
  )

  const otherGoalsCount = links.paused.length + links.completed.length

  return (
    <>
      <div className="flex flex-col gap-2">
        {section === 'goals' && (
          <section className="flex flex-col gap-1.5">
            <SectionTitle>{ru.pathLayout.goalsTitle}</SectionTitle>

            {links.active.length === 0 && otherGoalsCount === 0 && (
              <Card padding={2} className="flex flex-col items-start gap-1.5">
                <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
                  <Icon icon={Target} size={20} />
                </span>
                <p className="text-title font-semibold">{ru.pathLayout.noGoalTitle}</p>
                <p className="text-body text-label-secondary">{ru.pathLayout.noGoalHint}</p>
                <Button onClick={() => openGoal(null)}>{ru.plan.emptyGoalAction}</Button>
              </Card>
            )}

            {links.active.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {links.active.map((view, index) => renderGoalTile(view, index))}
              </div>
            )}

            {otherGoalsCount > 0 && (
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-expanded={showOtherGoals}
                  onClick={() => {
                    haptic()
                    setShowOtherGoals((show) => !show)
                  }}
                  className="touch flex w-full items-center justify-between gap-1 rounded-card bg-fill px-2 py-1 text-left text-body font-semibold"
                >
                  <span>{showOtherGoals ? ru.path.otherGoalsHide : ru.path.otherGoalsShow(otherGoalsCount)}</span>
                  <Icon icon={showOtherGoals ? ChevronUp : ChevronDown} size={18} className="shrink-0 text-label-secondary" />
                </button>
                <AnimatePresence initial={false}>
                  {showOtherGoals && (
                    <motion.div
                      variants={motionConfig.fade}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      transition={motionConfig.spring}
                      className="flex flex-col gap-1.5"
                    >
                      {links.paused.map((view, index) => renderGoalTile(view, index))}
                      {links.completed.map((view, index) => renderGoalTile(view, links.paused.length + index))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </section>
        )}

        {section === 'habits' && (
          <section className="flex flex-col gap-1.5">
            <SectionTitle>{ru.path.habits}</SectionTitle>

            {habits.length === 0 ? (
              <Card padding={2} className="flex flex-col items-start gap-1.5">
                <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-red/15 text-ring-red-label">
                  <Icon icon={Flame} size={20} />
                </span>
                <p className="text-title font-semibold">{ru.path.habitsEmptyTitle}</p>
                <p className="text-body text-label-secondary">{ru.path.habitsEmptyHint}</p>
                <Button onClick={() => navigate('/habit/new', { state: { source: 'catalog' } })}>
                  {ru.path.habitsEmptyAction}
                </Button>
              </Card>
            ) : (
              <div className="flex flex-col gap-1.5">
                {habits.map(({ habit, current, levelText, paused, history }) => {
                  const linkedGoals = links.habitGoals[habit.id] ?? []
                  const color = habitColor(habit.color)
                  const goalRef = linkedGoals[0] ?? null
                  const advice = generateHabitTileAdvice({
                    habit,
                    streak: current,
                    lexicon: ru.coachAi.habitAdvice,
                  })
                  const adviceTarget = {
                    id: habit.id,
                    kind: 'habit' as const,
                    title: habit.title,
                    details: {
                      mini: habit.mini,
                      time: habit.time,
                      anchor: habit.anchor,
                      fallback: habit.fallback,
                      streak: current,
                    },
                  }
                  return (
                    <EntityTile
                      key={habit.id}
                      wide
                      flipped={false}
                      color={color}
                      advice={advice}
                      requestAdvice={() => requestTileAdvice(adviceTarget)}
                      requestAdviceKey={JSON.stringify(adviceTarget)}
                      label={habit.title}
                      onPress={() => {
                        haptic()
                        setEditingHabitId(habit.id)
                      }}
                      leading={
                        <div className="flex w-full items-center justify-between gap-1">
                          <HabitIcon name={habit.icon} color={habit.color} size={36} />
                          <span className="inline-flex items-center gap-0.5 text-caption font-semibold text-warning">
                            <Icon
                              icon={paused ? Snowflake : Flame}
                              size={14}
                              className={paused ? 'text-ring-blue-label' : undefined}
                            />
                            <span className="tabular-nums">{current}</span>
                          </span>
                        </div>
                      }
                      title={habit.title}
                      meta={
                        <span className="flex w-full items-center justify-between gap-1">
                          <span className="truncate">{levelText}</span>
                          <HistoryDots marks={history} color={color} />
                        </span>
                      }
                      menu={{
                        label: ru.today.tileMore(habit.title),
                        quickItems: [
                          { id: 'edit', icon: Pencil, label: ru.path.actionEdit, onSelect: () => setEditingHabitId(habit.id) },
                        ],
                        items: [
                          ...(goalRef
                            ? [{ id: 'goal', icon: Target, label: goalRef.title, onSelect: () => openGoal(goalRef) }]
                            : []),
                          {
                            id: 'archive',
                            icon: Archive,
                            label: ru.today.actionArchive,
                            danger: true,
                            dividerBefore: Boolean(goalRef),
                            onSelect: () => run(archiveHabit(habit.id)),
                          },
                        ],
                      }}
                    />
                  )
                })}
              </div>
            )}

            {archived.length > 0 && (
              <section className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-expanded={showArchive}
                  onClick={() => {
                    haptic()
                    setShowArchive((show) => !show)
                  }}
                  className="touch flex w-full items-center justify-between gap-1 rounded-card bg-fill px-2 py-1 text-left text-body font-semibold"
                >
                  <span>{showArchive ? ru.path.archiveHide : ru.path.archiveShow(archived.length)}</span>
                  <Icon icon={showArchive ? ChevronUp : ChevronDown} size={18} className="shrink-0 text-label-secondary" />
                </button>
                <AnimatePresence initial={false}>
                  {showArchive && (
                    <motion.div variants={motionConfig.fade} initial="initial" animate="animate" exit="exit" transition={motionConfig.spring}>
                      <Card padding={1}>
                        <ul className="flex flex-col">
                          {archived.map((habit, index) => (
                            <li key={habit.id} className={['flex items-center gap-1 p-1', index > 0 ? 'row-separator-icon' : ''].join(' ')}>
                              <span className="opacity-60">
                                <HabitIcon name={habit.icon} color={habit.color} size={36} />
                              </span>
                              <button type="button" onClick={() => setEditingHabitId(habit.id)} className="touch min-w-0 flex-1 truncate text-left text-body text-label-secondary">
                                {habit.title}
                              </button>
                              <button
                                type="button"
                                className="touch flex items-center gap-0.5 px-0.5 text-caption font-medium text-accent"
                                onClick={() => run(restoreHabit(habit.id), ru.path.restored)}
                              >
                                <Icon icon={ArchiveRestore} size={18} />
                                {ru.path.restore}
                              </button>
                              <button
                                type="button"
                                className="touch flex items-center justify-center text-danger"
                                aria-label={`${ru.path.removeForever}: ${habit.title}`}
                                onClick={() => setRemoveHabitId(habit.id)}
                              >
                                <Icon icon={Trash2} size={18} />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </Card>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            )}
          </section>
        )}

        {section === 'skills' && (
          <section className="flex flex-col gap-1.5">
            <SectionTitle>{ru.path.skills}</SectionTitle>

            {skills.length === 0 ? (
              <Card padding={2} className="flex flex-col items-start gap-1.5">
                <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
                  <Icon icon={BookOpen} size={20} />
                </span>
                <p className="text-title font-semibold">{ru.skills.emptyTitle}</p>
                <p className="text-body text-label-secondary">{ru.skills.emptyHint}</p>
                <Button onClick={() => navigate('/skill/new')}>{ru.skills.emptyAction}</Button>
              </Card>
            ) : (
              <div className="flex flex-col gap-1.5">
                {skills.map((row) => {
                  const linkedGoals = links.skillGoals[row.skill.id] ?? []
                  const goalRef = linkedGoals[0] ?? null
                  const stageProgress = row.stage ? row.done / Math.max(1, row.stage.targetSessions) : 1
                  const metaText = row.stage
                    ? ru.path.skillStageShort(row.skill.currentStage + 1, row.skill.stages.length, row.done, row.stage.targetSessions)
                    : ru.skills.finished
                  const skillAdvice = {
                    fullText: row.skill.title,
                    advice: `${ru.skills.coachGuide.step1} ${ru.skills.coachGuide.step2}`,
                    discussPrompt: ru.skills.coachGuide.coachPrompt(row.skill.title),
                  }
                  const skillAdviceTarget = {
                    id: row.skill.id,
                    kind: 'skill' as const,
                    title: row.skill.title,
                    details: {
                      goal: row.skill.goal,
                      stage: `${row.skill.currentStage + 1}/${row.skill.stages.length}`,
                      sessions: row.done,
                      targetSessions: row.stage?.targetSessions,
                    },
                  }
                  return (
                    <EntityTile
                      key={row.skill.id}
                      wide
                      flipped={false}
                      color="var(--color-ring-green)"
                      advice={skillAdvice}
                      requestAdvice={() => requestTileAdvice(skillAdviceTarget)}
                      requestAdviceKey={JSON.stringify(skillAdviceTarget)}
                      label={row.skill.title}
                      onPress={() => {
                        haptic()
                        navigate(`/skill/${row.skill.id}`)
                      }}
                      leading={
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
                            <Icon icon={BookOpen} size={20} />
                          </span>
                          <div className="flex items-center gap-1">
                            <motion.button
                              type="button"
                              whileTap={motionConfig.pressIcon.whileTap}
                              transition={motionConfig.spring}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation()
                                haptic()
                                navigate(`/skill/${row.skill.id}/session`)
                              }}
                              aria-label={ru.skills.coachGuide.gameplayIconAria(row.skill.title)}
                              className="touch flex size-7 items-center justify-center rounded-full bg-ring-green/20 text-ring-green-label"
                            >
                              <Icon icon={Gamepad2} size={15} />
                            </motion.button>
                            <span className="inline-flex items-center gap-0.5 text-caption font-semibold text-ring-green-label">
                              <Icon icon={Timer} size={13} />
                              <span className="tabular-nums">{row.xp}</span>
                            </span>
                          </div>
                        </div>
                      }
                      title={row.skill.title}
                      meta={<span className="truncate">{metaText}</span>}
                      progress={stageProgress}
                      menu={{
                        label: ru.today.tileMore(row.skill.title),
                        quickItems: [
                          {
                            id: 'start',
                            icon: Play,
                            label: ru.skills.startSession,
                            onSelect: () => navigate(`/skill/${row.skill.id}/session`),
                          },
                          {
                            id: 'open',
                            icon: BookOpen,
                            label: ru.path.actionOpen,
                            onSelect: () => navigate(`/skill/${row.skill.id}`),
                          },
                        ],
                        items: goalRef
                          ? [{ id: 'goal', icon: Target, label: goalRef.title, onSelect: () => openGoal(goalRef) }]
                          : [],
                      }}
                    />
                  )
                })}
              </div>
            )}
          </section>
        )}
      </div>

      <HabitEditSheet
        habit={allHabits.find((habit) => habit.id === editingHabitId) ?? null}
        onClose={() => setEditingHabitId(null)}
      />
      <GoalSheet
        open={goalOpen}
        onClose={() => setGoalOpen(false)}
        goal={editingGoal}
      />
      <ConfirmSheet
        open={removeHabitId !== null}
        title={ru.path.removeTitle(archived.find((habit) => habit.id === removeHabitId)?.title ?? '')}
        message={ru.path.removeHint}
        confirmLabel={ru.path.removeForever}
        danger
        onClose={() => setRemoveHabitId(null)}
        onConfirm={() => {
          if (removeHabitId) run(removeHabitForever(removeHabitId), ru.path.removed)
        }}
      />
    </>
  )
}
