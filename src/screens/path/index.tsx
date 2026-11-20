import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, Reorder, motion } from 'framer-motion'
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  ChevronRight,
  Flame,
  Pencil,
  Play,
  Plus,
  Snowflake,
  Timer,
  Trash2,
} from 'lucide-react'
import { ru } from '../../content/ru'
import type { Goal } from '../../db/types'
import { Button, Card, ConfirmSheet, HabitIcon, Icon, Screen, Segmented, habitColor } from '../../design/components'
import { ActionMenu } from '../../design/components/ActionMenu'
import { useMotion } from '../../design/motion'
import { today } from '../../engine/dates'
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
import { TaskSheet } from '../plan/TaskSheet'
import { GoalCard } from './GoalCard'

type PathFilter = 'goals' | 'habits' | 'skills'

const FILTERS = [
  { value: 'goals', label: ru.plan.segments.goals },
  { value: 'habits', label: ru.path.habits },
  { value: 'skills', label: ru.path.skills },
] as const

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="touch flex items-center justify-center text-accent">
      <Icon icon={Plus} size={24} />
    </button>
  )
}

function SectionHeading({ children }: { children: string }) {
  return <h2 className="px-1 text-title font-bold">{children}</h2>
}

export function PathScreen() {
  const navigate = useNavigate()
  const motionConfig = useMotion()
  const { habits, archived } = usePath()
  const allHabits = useHabitStore((state) => state.habits)
  const skills = useSkillList()
  const links = useDevelopmentLinks()
  const allGoals = useGoalStore((state) => state.goals)
  const setGoalStatus = useGoalStore((state) => state.setStatus)
  const archiveHabit = useHabitStore((state) => state.archive)
  const restoreHabit = useHabitStore((state) => state.restore)
  const removeHabitForever = useHabitStore((state) => state.removeForever)
  const reorderHabits = useHabitStore((state) => state.reorder)
  const toast = useUiStore((state) => state.toast)

  const [filter, setFilter] = useState<PathFilter>('goals')
  const [expandedGoal, setExpandedGoal] = useState('')
  const [showOtherGoals, setShowOtherGoals] = useState(false)
  const [showArchive, setShowArchive] = useState(false)
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null)
  const [removeHabitId, setRemoveHabitId] = useState<string | null>(null)
  const [taskOpen, setTaskOpen] = useState(false)
  const [taskGoalId, setTaskGoalId] = useState<string | null>(null)
  const editingGoal = editingGoalId ? allGoals.find((goal) => goal.id === editingGoalId) ?? null : null

  const run = (promise: Promise<unknown>, done?: string) =>
    void promise.then(() => done && toast(done)).catch(() => toast(ru.common.saveError))

  const openGoal = (goal: Goal | null) => {
    setEditingGoalId(goal?.id ?? null)
    setGoalOpen(true)
  }
  const openGoalTask = (goal: Goal | null) => {
    setGoalOpen(false)
    setTaskGoalId(goal?.id ?? null)
    setTaskOpen(true)
  }
  const reorder = (ids: string[]) => {
    const current = habits.map(({ habit }) => habit.id)
    if (ids.length === current.length && ids.every((id, index) => id === current[index])) return
    run(reorderHabits(ids))
  }
  const openNext = (view: GoalView) => {
    if (view.next?.kind === 'task') {
      const date = view.next.task.date ?? today()
      navigate(`/plan?goal=${encodeURIComponent(view.goal.id)}&date=${date}`)
      return
    }
    openGoal(view.goal)
  }
  const toggleExpanded = (goalId: string) => {
    setExpandedGoal((current) => (current === goalId ? '__collapsed__' : goalId))
  }
  const goalCard = (view: GoalView, index: number) => (
    <GoalCard
      key={view.goal.id}
      view={view}
      index={index}
      tone={index % 2 === 0 ? 'green' : 'blue'}
      expanded={expandedGoal === view.goal.id || (expandedGoal === '' && index === 0)}
      onExpand={() => toggleExpanded(view.goal.id)}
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
      onAddTask={() => openGoalTask(view.goal)}
    />
  )

  const headerAction =
    filter === 'goals'
      ? ru.plan.addGoal
      : filter === 'habits'
        ? ru.path.addHabit
        : ru.skills.add
  const addItem = () => {
    if (filter === 'goals') openGoal(null)
    else if (filter === 'habits') navigate('/habit/new', { state: { source: 'catalog' } })
    else navigate('/skill/new')
  }

  return (
    <Screen title={ru.screens.path} subtitle={ru.pathLayout.hint} tabbed trailing={<AddButton label={headerAction} onClick={addItem} />}>
      <div className="flex flex-col gap-2">
        <Segmented options={FILTERS} value={filter} onChange={setFilter} label={ru.pathLayout.directions} />

        {filter === 'goals' && (
          <section className="flex flex-col gap-1">
            <div className="flex items-end justify-between gap-1">
              <div>
                <p className="text-tab-label font-semibold uppercase tracking-wide text-label-secondary">{ru.pathLayout.directions}</p>
                <SectionHeading>{ru.pathLayout.goalsTitle}</SectionHeading>
              </div>
              {(links.paused.length > 0 || links.completed.length > 0) && (
                <Button variant="ghost" onClick={() => setShowOtherGoals((show) => !show)}>
                  {ru.pathLayout.manage}
                </Button>
              )}
            </div>
            <p className="px-1 text-caption text-label-secondary">{ru.pathLayout.intro}</p>

            {links.active.length === 0 && links.paused.length === 0 && links.completed.length === 0 && (
              <Card padding={2} className="mt-1 flex flex-col items-start gap-1">
                <p className="text-title font-semibold">{ru.pathLayout.noGoalTitle}</p>
                <p className="text-body text-label-secondary">{ru.pathLayout.noGoalHint}</p>
                <Button onClick={() => openGoal(null)}>{ru.plan.emptyGoalAction}</Button>
              </Card>
            )}

            {links.active.length > 0 && (
              <div className="mt-1 flex flex-col gap-1">
                {links.active.map((view, index) => goalCard(view, index))}
              </div>
            )}

            <Card padding={1} className="mt-1 flex flex-col gap-0.5">
              <div>
                <h3 className="text-body font-semibold">{ru.pathLayout.unlinkedTasks}</h3>
                <p className="text-caption text-label-secondary">{ru.pathLayout.unlinkedTasksHint}</p>
              </div>
              <Button variant="secondary" className="w-full" onClick={() => openGoalTask(null)}>
                <Icon icon={Plus} size={18} />
                {ru.pathLayout.addUnlinkedTask}
              </Button>
            </Card>

            {showOtherGoals && links.paused.length > 0 && (
              <section className="mt-1 flex flex-col gap-1">
                <SectionHeading>{ru.pathLayout.pausedGoals}</SectionHeading>
                {links.paused.map((view, index) => goalCard(view, index))}
              </section>
            )}
            {showOtherGoals && links.completed.length > 0 && (
              <section className="mt-1 flex flex-col gap-1">
                <SectionHeading>{ru.pathLayout.completedGoals}</SectionHeading>
                {links.completed.map((view, index) => goalCard(view, index))}
              </section>
            )}
            <Button variant="secondary" className="mt-1" onClick={() => openGoal(null)}>
              <Icon icon={Plus} size={18} className="mr-0.5" />
              {ru.plan.addGoal}
            </Button>
          </section>
        )}

        {filter === 'habits' && (
          <section className="flex flex-col gap-1">
            <div className="flex items-end justify-between gap-1">
              <div>
                <p className="text-tab-label font-semibold uppercase tracking-wide text-label-secondary">{ru.pathLayout.recurring}</p>
                <SectionHeading>{ru.path.habits}</SectionHeading>
              </div>
              <AddButton label={ru.path.addHabit} onClick={() => navigate('/habit/new', { state: { source: 'catalog' } })} />
            </div>
            {habits.length === 0 ? (
              <Card padding={2} className="flex flex-col items-start gap-1">
                <p className="text-body text-label-secondary">{ru.path.habitsEmptyHint}</p>
                <Button onClick={() => navigate('/habit/new', { state: { source: 'catalog' } })}>{ru.path.habitsEmptyAction}</Button>
              </Card>
            ) : (
              <Reorder.Group axis="y" values={habits.map(({ habit }) => habit.id)} onReorder={reorder} className="flex flex-col gap-1">
                {habits.map(({ habit, current, best, levelText, paused, history }) => {
                  const linkedGoals = links.habitGoals[habit.id] ?? []
                  const color = habitColor(habit.color)
                  return (
                    <Reorder.Item key={habit.id} value={habit.id} className="list-none">
                      <Card padding={1} className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingHabitId(habit.id)}
                            className="touch flex min-w-0 flex-1 items-center gap-1 text-left"
                            aria-label={ru.path.actionEdit + ': ' + habit.title}
                          >
                            <HabitIcon name={habit.icon} color={habit.color} />
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate text-body font-semibold">{habit.title}</span>
                              <span className="truncate text-caption text-label-secondary">
                                {ru.path.level(habit.level + 1, habit.progression.length)} · {levelText}
                              </span>
                            </span>
                          </button>
                          {paused && <Icon icon={Snowflake} size={16} className="shrink-0 text-ring-blue-label" />}
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-caption font-semibold text-warning">
                            <Icon icon={Flame} size={14} />
                            <span>{ru.path.streak(current, best)}</span>
                          </span>
                          <ActionMenu
                            label={ru.today.tileMore(habit.title)}
                            items={[
                              { id: 'edit', icon: Pencil, label: ru.path.actionEdit, onSelect: () => setEditingHabitId(habit.id) },
                              {
                                id: 'archive',
                                icon: Archive,
                                label: ru.today.actionArchive,
                                danger: true,
                                dividerBefore: true,
                                onSelect: () => run(archiveHabit(habit.id)),
                              },
                            ]}
                          />
                        </div>
                        <div className="ml-1 flex flex-wrap items-center justify-between gap-1">
                          {linkedGoals.length > 0 ? (
                            <div className="flex min-w-0 flex-1 flex-wrap gap-0.5">
                              {linkedGoals.map((goal) => (
                                <button
                                  key={goal.id}
                                  type="button"
                                  onClick={() => openGoal(goal)}
                                  className="touch max-w-full truncate text-left text-caption text-accent"
                                >
                                  {ru.pathLayout.contribution(goal.title)}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="min-w-0 flex-1 text-caption text-label-secondary">{ru.pathLayout.ownHabit}</span>
                          )}
                          <span className="shrink-0 text-tab-label text-label-secondary">{ru.path.historyLabel}</span>
                        </div>
                        <div className="ml-1">
                          <HistoryDots marks={history} color={color} />
                        </div>
                      </Card>
                    </Reorder.Item>
                  )
                })}
              </Reorder.Group>
            )}
            <p className="px-1 pt-0.5 text-caption text-label-secondary">{ru.pathLayout.standaloneHint}</p>
            {archived.length > 0 && (
              <section className="mt-1 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => setShowArchive((show) => !show)}
                  className="touch flex items-center gap-1 self-start px-1 text-body font-medium text-accent"
                >
                  <Icon icon={ChevronRight} size={18} className={['transition-transform', showArchive ? 'rotate-90' : ''].join(' ')} />
                  {showArchive ? ru.path.archiveHide : ru.path.archiveShow(archived.length)}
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

        {filter === 'skills' && (
          <section className="flex flex-col gap-1">
            <div className="flex items-end justify-between gap-1">
              <div>
                <p className="text-tab-label font-semibold uppercase tracking-wide text-label-secondary">{ru.pathLayout.learning}</p>
                <SectionHeading>{ru.path.skills}</SectionHeading>
              </div>
              <AddButton label={ru.skills.add} onClick={() => navigate('/skill/new')} />
            </div>
            {skills.length === 0 ? (
              <Card padding={2} className="flex flex-col items-start gap-1">
                <p className="text-title font-semibold">{ru.skills.emptyTitle}</p>
                <p className="text-body text-label-secondary">{ru.skills.emptyHint}</p>
                <Button onClick={() => navigate('/skill/new')}>{ru.skills.emptyAction}</Button>
              </Card>
            ) : (
              <div className="flex flex-col gap-1">
                {skills.map((row) => {
                  const linkedGoals = links.skillGoals[row.skill.id] ?? []
                  return (
                    <Card key={row.skill.id} padding={1} className="flex flex-col gap-0.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/skill/${row.skill.id}`)}
                        className="touch flex min-h-[var(--stride-touch)] items-center gap-1 text-left"
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-button bg-ring-green/15 text-ring-green-label">
                          <BookOpen size={19} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-body font-semibold">{row.skill.title}</span>
                          <span className="truncate text-caption text-label-secondary">
                            {row.stage
                              ? ru.skills.stageOf(row.skill.currentStage + 1, row.skill.stages.length)
                              : ru.skills.finished}
                          </span>
                        </span>
                        <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
                      </button>
                      {linkedGoals.length > 0 ? (
                        <div className="ml-1 flex flex-wrap gap-0.5">
                          {linkedGoals.map((goal) => (
                            <button
                              key={goal.id}
                              type="button"
                              onClick={() => openGoal(goal)}
                              className="touch max-w-full truncate text-left text-caption text-accent"
                            >
                              {ru.pathLayout.contribution(goal.title)}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <span className="ml-1 text-caption text-label-secondary">{ru.pathLayout.ownSkill}</span>
                      )}
                      <div className="ml-1 flex flex-wrap items-center justify-between gap-0.5 text-caption text-label-secondary">
                        <span>
                          {row.stage
                            ? ru.skills.sessionsProgress(row.done, row.stage.targetSessions)
                            : ru.skills.finished}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Icon icon={Timer} size={14} className="text-ring-green-label" />
                          {ru.path.skillMinutes(row.xp)}
                        </span>
                      </div>
                      {row.due > 0 && <span className="ml-1 text-caption text-accent">{ru.skills.dueCards(row.due)}</span>}
                      <div className="mt-0.5 flex gap-0.5">
                        <Button variant="secondary" className="flex-1" onClick={() => navigate(`/skill/${row.skill.id}`)}>
                          {ru.path.actionOpen}
                        </Button>
                        <Button className="flex-1" onClick={() => navigate(`/skill/${row.skill.id}/session`)}>
                          <Icon icon={Play} size={16} className="mr-0.5" />
                          {ru.skills.startSession}
                        </Button>
                      </div>
                    </Card>
                  )
                })}
              </div>
            )}
            <p className="px-1 pt-0.5 text-caption text-label-secondary">{ru.pathLayout.standaloneHint}</p>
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
        onAddTask={openGoalTask}
      />
      <TaskSheet
        open={taskOpen}
        onClose={() => setTaskOpen(false)}
        task={null}
        defaultDate={today()}
        defaultGoalId={taskGoalId}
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
