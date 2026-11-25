import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Archive,
  ArchiveRestore,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Flame,
  Gamepad2,
  Pencil,
  Play,
  Plus,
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
  Screen,
  SectionTitle,
  Segmented,
  habitColor,
} from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { today } from '../../engine/dates'
import { useDevelopmentLinks } from '../../state/development'
import { useGoalStore } from '../../state/goals'
import { useHabitStore } from '../../state/habits'
import { usePath } from '../../state/path'
import type { GoalView } from '../../state/planView'
import { useProgress } from '../../state/progress'
import { useSkillList } from '../../state/skillViews'
import { useUiStore } from '../../state/ui'
import { HabitEditSheet } from '../today/HabitEditSheet'
import { HistoryDots } from '../today/HabitTile'
import { GoalSheet } from '../plan/GoalSheet'
import { generateHabitTileAdvice } from '../../engine/coach/tileAdvice'
import { requestTileAdvice } from '../../state/coachTileAdvice'
import { ChatButton } from '../shell/ChatButton'
import { ProfileButton } from '../shell/ProfileButton'
import { GoalCard } from './GoalCard'

type PathFilter = 'all' | 'goals' | 'habits' | 'skills'

const FILTERS = [
  { value: 'all', label: ru.categories.all },
  { value: 'goals', label: ru.plan.segments.goals },
  { value: 'habits', label: ru.path.habits },
  { value: 'skills', label: ru.path.skills },
] as const

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  const m = useMotion()
  return (
    <motion.button
      type="button"
      whileTap={m.pressIcon.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        onClick()
      }}
      aria-label={label}
      className="touch flex items-center justify-center text-accent"
    >
      <Icon icon={Plus} size={24} />
    </motion.button>
  )
}

/** Вкладка «Путь»: плиточное представление Целей, Привычек и Навыков в одном стиле с «Опорой» и «Сегодня». */
export function PathScreen() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const motionConfig = useMotion()
  const { habits, archived } = usePath()
  const allHabits = useHabitStore((state) => state.habits)
  const habitsLoaded = useHabitStore((state) => state.loaded)
  const skills = useSkillList()
  const links = useDevelopmentLinks()
  const progress = useProgress()
  const allGoals = useGoalStore((state) => state.goals)
  const goalsLoaded = useGoalStore((state) => state.loaded)
  const setGoalStatus = useGoalStore((state) => state.setStatus)
  const archiveHabit = useHabitStore((state) => state.archive)
  const restoreHabit = useHabitStore((state) => state.restore)
  const removeHabitForever = useHabitStore((state) => state.removeForever)
  const toast = useUiStore((state) => state.toast)

  const [filter, setFilter] = useState<PathFilter>('all')
  const [flippedGoalId, setFlippedGoalId] = useState<string | null>(null)
  const [flippedHabitId, setFlippedHabitId] = useState<string | null>(null)
  const [flippedSkillId, setFlippedSkillId] = useState<string | null>(null)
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
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, allHabits, allGoals, habitsLoaded, goalsLoaded])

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

  const renderGoalTile = (view: GoalView, index: number, totalInGroup: number) => (
    <GoalCard
      key={view.goal.id}
      view={view}
      tone={index % 2 === 0 ? 'green' : 'blue'}
      expanded={flippedGoalId === view.goal.id}
      wide={totalInGroup === 1}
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

  const headerAction =
    filter === 'all' || filter === 'goals'
      ? ru.plan.addGoal
      : filter === 'habits'
        ? ru.path.addHabit
        : ru.skills.add
  const addItem = () => {
    if (filter === 'all' || filter === 'goals') openGoal(null)
    else if (filter === 'habits') navigate('/habit/new', { state: { source: 'catalog' } })
    else navigate('/skill/new')
  }

  const otherGoalsCount = links.paused.length + links.completed.length
  const showGoals = filter === 'all' || filter === 'goals'
  const showHabits = filter === 'all' || filter === 'habits'
  const showSkills = filter === 'all' || filter === 'skills'

  return (
    <Screen
      title={ru.screens.path}
      subtitle={ru.pathLayout.hint}
      tabbed
      leading={<ProfileButton />}
      trailing={
        <div className="flex items-center">
          <ChatButton />
          <AddButton label={headerAction} onClick={addItem} />
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-1">
          <EntityTile
            wide
            flipped={false}
            color="var(--color-ring-green)"
            label={ru.profile.rhythmOpen}
            onPress={() => navigate('/progress')}
            leading={
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
                  <Icon icon={BarChart3} size={20} />
                </span>
                <span className="flex items-center gap-1 text-caption font-semibold tabular-nums text-label-secondary">
                  <span className="inline-flex items-center gap-0.5 text-warning">
                    <Icon icon={Flame} size={13} />
                    {progress.records.bestStreak}
                  </span>
                  <span>·</span>
                  <span>{progress.records.doneDays}</span>
                  <span>·</span>
                  <span className="text-ring-green-label">
                    {ru.progress.earnedOf(progress.earnedCount, progress.achievements.length)}
                  </span>
                </span>
              </div>
            }
            title={ru.profile.progressRowTitle}
            meta={<span className="truncate">{ru.profile.progressRowHint}</span>}
            progress={progress.achievements.length > 0 ? progress.earnedCount / progress.achievements.length : null}
          />
        </div>

        <Segmented options={FILTERS} value={filter} onChange={setFilter} label={ru.pathLayout.directions} />

        {showGoals && (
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
              <div className="grid grid-cols-2 gap-1">
                {links.active.map((view, index) => renderGoalTile(view, index, links.active.length))}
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
                      className="grid grid-cols-2 gap-1"
                    >
                      {links.paused.map((view, index) => renderGoalTile(view, index, otherGoalsCount))}
                      {links.completed.map((view, index) => renderGoalTile(view, links.paused.length + index, otherGoalsCount))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </section>
        )}

        {showHabits && (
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
              <div className="grid grid-cols-2 gap-1">
                {habits.map(({ habit, current, best, levelText, paused, history }) => {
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
                      wide={habits.length === 1}
                      flipped={flippedHabitId === habit.id}
                      color={color}
                      advice={advice}
                      requestAdvice={() => requestTileAdvice(adviceTarget)}
                      requestAdviceKey={JSON.stringify(adviceTarget)}
                      label={habit.title}
                      onPress={() => setFlippedHabitId((cur) => (cur === habit.id ? null : habit.id))}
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
                      back={
                        <>
                          <div className="flex items-center gap-1 pr-5">
                            <HabitIcon name={habit.icon} color={habit.color} size={36} />
                            <span className="text-tab-label font-semibold uppercase text-label-secondary">
                              {ru.path.levelShort(habit.level + 1, habit.progression.length)}
                            </span>
                          </div>
                          <span className="mt-auto line-clamp-1 text-body font-semibold">
                            {ru.path.streak(current, best)}
                          </span>
                          <div className="flex items-center justify-between gap-1">
                            <span className="min-w-0 flex-1 truncate text-caption text-label-secondary">
                              {goalRef ? ru.pathLayout.contribution(goalRef.title) : ru.pathLayout.ownHabit}
                            </span>
                            <motion.button
                              type="button"
                              whileTap={motionConfig.pressIcon.whileTap}
                              transition={motionConfig.spring}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation()
                                haptic()
                                setEditingHabitId(habit.id)
                              }}
                              className="inline-flex min-h-3.5 shrink-0 items-center gap-0.5 rounded-full bg-card px-1.5 py-0.5 text-caption font-semibold text-accent shadow-xs"
                            >
                              <span>{ru.path.actionEdit}</span>
                              <Icon icon={ChevronRight} size={14} />
                            </motion.button>
                          </div>
                        </>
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

        {showSkills && (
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
              <div className="grid grid-cols-2 gap-1">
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
                      wide={skills.length === 1}
                      flipped={flippedSkillId === row.skill.id}
                      color="var(--color-ring-green)"
                      advice={skillAdvice}
                      requestAdvice={() => requestTileAdvice(skillAdviceTarget)}
                      requestAdviceKey={JSON.stringify(skillAdviceTarget)}
                      label={row.skill.title}
                      onPress={() => setFlippedSkillId((cur) => (cur === row.skill.id ? null : row.skill.id))}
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
                      back={
                        <>
                          <div className="flex items-center gap-1 pr-5">
                            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
                              <Icon icon={Play} size={18} />
                            </span>
                            {row.due > 0 && (
                              <span className="text-tab-label font-semibold uppercase text-accent">
                                {ru.path.skillCardsBadge(row.due)}
                              </span>
                            )}
                          </div>
                          <span className="mt-auto line-clamp-1 text-body font-semibold">
                            {row.due > 0 ? ru.skills.dueCards(row.due) : ru.path.skillMinutes(row.xp)}
                          </span>
                          <div className="flex items-center justify-between gap-1">
                            <span className="min-w-0 flex-1 truncate text-caption text-label-secondary">
                              {goalRef ? ru.pathLayout.contribution(goalRef.title) : ru.pathLayout.ownSkill}
                            </span>
                            <motion.button
                              type="button"
                              whileTap={motionConfig.pressIcon.whileTap}
                              transition={motionConfig.spring}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation()
                                haptic()
                                navigate(`/skill/${row.skill.id}`)
                              }}
                              className="inline-flex min-h-3.5 shrink-0 items-center gap-0.5 rounded-full bg-card px-1.5 py-0.5 text-caption font-semibold text-ring-green-label shadow-xs"
                            >
                              <span>{ru.path.openSkillShort}</span>
                              <Icon icon={ChevronRight} size={14} />
                            </motion.button>
                          </div>
                        </>
                      }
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
    </Screen>
  )
}
