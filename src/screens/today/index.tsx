import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Archive,
  ChevronRight,
  CircleSlash,
  GraduationCap,
  History,
  Layers,
  LifeBuoy,
  Lightbulb,
  Pencil,
  Play,
  RotateCcw,
  Snowflake,
  Sparkles,
} from 'lucide-react'
import { ru } from '../../content/ru'
import {
  Button,
  Card,
  EntityTile,
  Icon,
  Screen,
  SectionTitle,
  Sheet,
  habitColor,
  type ActionMenuItem,
  type ActionMenuProps,
  type ActionMenuQuickItem,
} from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { openChatSheet } from '../../design/navigation'
import { weekday } from '../../engine/dates'
import { nowStepReason, type NowStep } from '../../engine/nowStep'
import { useToday, type TodayHabit } from '../../state/today'
import { useHabitStore } from '../../state/habits'
import { useUiStore } from '../../state/ui'
import { InstallBanner } from '../shell/InstallBanner'
import { HabitTile, HistoryDots } from './HabitTile'
import { AddButton } from '../shell/AddButton'
import { ChatButton } from '../shell/ChatButton'
import { ProfileButton } from '../shell/ProfileButton'
import { CoachLine } from './CoachLine'
import { CoachNudge } from './CoachNudge'
import { useCoach, type BridgeViewItem } from '../../state/coach'
import { executeBridgeAction, type BridgeExecutionResult } from '../../state/bridgeExecutor'
import { useHour } from '../../state/clock'
import { useNowStep } from '../../state/nowStep'
import { useCoachAiStore } from '../../state/coachAi'
import { useSyncStore } from '../../state/sync'
import { usePlanDay } from '../../state/planView'
import { useTaskStore } from '../../state/tasks'
import { useProfileStore } from '../../state/profile'
import { useJournalStore, type JournalDraft, type JournalScore } from '../../state/journal'
import type { CoachAction } from '../../engine/coach'
import type { AgentInstrument, AgentLoop } from '../../engine/coach/agentDesk'
import { AgentDeskCard } from './AgentDeskCard'
import { TodayHero } from './TodayHero'
import { useTodayTaskLink } from './todayTaskLink'
import { HabitEditSheet } from './HabitEditSheet'
import { WoopSheet } from './WoopSheet'
import { HabitPlan } from './HabitPlan'
import { ReviewSheet } from './ReviewSheet'
import { OverdueTasksNotice } from './OverdueTasksNotice'
import { OverdueTasksSheet } from './OverdueTasksSheet'
import { JournalComposer } from '../journal/JournalComposer'

function greeting(h: number): string {
  if (h < 5) return ru.today.greetingNight
  if (h < 12) return ru.today.greetingMorning
  if (h < 18) return ru.today.greetingDay
  return ru.today.greetingEvening
}

export function TodayScreen() {
  const navigate = useNavigate()
  const m = useMotion()
  const view = useToday()
  const planDay = usePlanDay(view.date)
  const openTask = useTodayTaskLink()
  const tasksLoaded = useTaskStore((state) => state.loaded)
  const coach = useCoach()
  const acceptProposal = useHabitStore((s) => s.acceptProposal)
  const declineProposal = useHabitStore((s) => s.declineProposal)
  const mark = useHabitStore((s) => s.mark)
  const markYesterday = useHabitStore((s) => s.markYesterday)
  const clearToday = useHabitStore((s) => s.clearToday)
  const archive = useHabitStore((s) => s.archive)
  const restore = useHabitStore((s) => s.restore)
  const habits = useHabitStore((s) => s.habits)
  const toast = useUiStore((s) => s.toast)
  const celebrate = useUiStore((s) => s.celebrate)

  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [returnToDetailsId, setReturnToDetailsId] = useState<string | null>(null)
  const [skipHabitId, setSkipHabitId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [woopId, setWoopId] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reflectionComposer, setReflectionComposer] = useState<{ open: boolean; key: number }>({ open: false, key: 0 })
  const [showOthers, setShowOthers] = useState(false)

  const [tipOpen, setTipOpen] = useState(false)
  const [overdueOpen, setOverdueOpen] = useState(false)
  const recordReflection = useProfileStore((s) => s.recordReflection)
  const saveJournalEntry = useJournalStore((s) => s.save)
  const aiEnabled = useCoachAiStore((s) => Boolean(s.settings?.enabled))
  const hasSession = useSyncStore((s) => Boolean(s.session?.token))
  const canOpenChat = aiEnabled && hasSession
  const hasOverdueTasks = tasksLoaded && planDay.overdue.length > 0
  const nowStep = useNowStep(view, planDay)
  const isUrgentActive = Boolean(coach.urgent && !coach.dismissed && coach.line)
  const nowReason =
    nowStep && !isUrgentActive ? nowStepReason(nowStep, coach.line?.text ?? null, coach.plan?.action ?? null) : null

  const runNowStep = (step: NowStep) => {
    if (step.kind === 'habit' && step.id) {
      const row = view.habits.find((h) => h.habit.id === step.id)
      if (row && row.target !== null) void view.bump(step.id)
      else void view.toggle(step.id)
    } else if (step.kind === 'task' && step.id) openTask(step.id)
    else if (step.kind === 'practice' && step.id) navigate(`/skill/${step.id}/session`)
    else if (step.kind === 'reflection') setReflectionComposer((prev) => ({ open: true, key: prev.key + 1 }))
  }

  const saveEveningReflection = async (draft: JournalDraft) => {
    const metrics = {
      ...(draft.energy !== null ? { energy: draft.energy } : {}),
      ...(draft.stress !== null ? { stress: draft.stress } : {}),
    }
    await recordReflection(
      draft.mood ?? 3,
      draft.body.trim() || null,
      Object.keys(metrics).length > 0 ? metrics : undefined,
    )
    if (hasSession) {
      const outcome = await saveJournalEntry(draft).catch(() => 'failed')
      if (outcome === 'failed' || outcome === 'signed-out') {
        toast(outcome === 'signed-out' ? ru.journal.signedOut : ru.common.saveError)
        return false as const
      }
    }
    setReflectionComposer((prev) => ({ ...prev, open: false }))
    toast(ru.today.reflectionDone)
    if (view.allHabitsDone && view.rings.green.complete) celebrate()
  }

  const openChatWith = (prompt: string | null = null) => {
    openChatSheet({ prompt })
  }

  /** «Подробнее» под репликой: продолжить именно её, а не пустой разговор. */
  const askAboutLine = () =>
    openChatWith(
      coach.smartBridge.primary?.chatSeedPrompt ?? (coach.line ? ru.coachAi.chat.detailsSeed(coach.line.text) : null),
    )

  const toastResult = (res: BridgeExecutionResult) => {
    const undo = res.ok ? res.undo : undefined
    toast(
      res.label,
      undo
        ? {
            label: ru.common.undo,
            run: () => {
              void undo()
                .then(() => toast(ru.coachAi.chat.undoneToast))
                .catch(() => toast(ru.common.saveError))
            },
          }
        : undefined,
    )
  }

  const loopId = coach.agentDesk?.loop?.id ?? null
  const { markAgentLoopShown } = coach
  useEffect(() => {
    if (loopId) markAgentLoopShown(loopId)
  }, [loopId, markAgentLoopShown])

  const openLoop = (loop: AgentLoop) =>
    openChatSheet({ openLoop: { id: loop.id, question: loop.question, daysAgo: loop.daysAgo, private: loop.private } })

  const dismissLoop = (id: string) => {
    const undo = coach.dismissAgentLoop(id)
    toast(ru.coachAi.agent.loopDismissedToast, { label: ru.coachAi.agent.undoLabel, run: () => void undo() })
  }

  const applyInstrument = (instrument: AgentInstrument) => {
    void coach
      .applyAgentInstrument(instrument, (to) => navigate(to))
      .then(toastResult)
      .catch(() => toast(ru.common.saveError))
  }

  const dismissInstrument = (id: string) => {
    coach.dismissAgentInstrument(id)
    toast(ru.coachAi.agent.instrumentDismissedToast)
  }

  const undoAutoAction = (id: string) => {
    void coach
      .undoAgentAutoAction(id)
      .then((undone) => {
        if (undone) toast(ru.coachAi.agent.autoUndoneToast)
      })
      .catch(() => toast(ru.common.saveError))
  }

  const handleInlineBridge = (item: BridgeViewItem) => {
    if (item.chatSeedPrompt && canOpenChat) {
      openChatWith(item.chatSeedPrompt)
      return
    }
    void executeBridgeAction(item.action, {
      bridgeId: item.id,
      onNavigate: (to) => navigate(to),
      onTelemetry: coach.recordBridgeEvent,
    })
      .then(toastResult)
      .catch(() => toast(ru.common.saveError))
  }

  const [, mo, d] = view.date.split('-').map(Number)
  const subtitle = ru.today.date(ru.weekdaysLong[weekday(view.date) - 1], d, ru.monthsGenitive[mo - 1])
  const title = greeting(useHour())
  // Кольцо привычек или все три кольца замкнулись прямо сейчас (не при открытии экрана) — конфетти и похвала.
  const wasAllHabitsDone = useRef(view.allHabitsDone)
  const wasAllRingsDone = useRef(view.allRingsDone)
  useEffect(() => {
    if (view.allRingsDone && !wasAllRingsDone.current) {
      celebrate()
      toast(ru.today.allRingsDone)
    } else if (view.allHabitsDone && !wasAllHabitsDone.current) {
      celebrate()
      toast(ru.today.allDone)
    }
    wasAllHabitsDone.current = view.allHabitsDone
    wasAllRingsDone.current = view.allRingsDone
  }, [view.allHabitsDone, view.allRingsDone, celebrate, toast])

  const detailsRow = view.habits.find((r) => r.habit.id === detailsId) ?? null
  const skipRow = view.habits.find((r) => r.habit.id === skipHabitId) ?? null

  const runAction = (fn: () => Promise<void>) => {
    void fn().catch(() => toast(ru.common.saveError))
  }

  const buildHabitMenu = (row: TodayHabit): ActionMenuProps => {
    const quickItems: ActionMenuQuickItem[] = []
    if (row.scheduled) {
      if (row.status !== 'mini') {
        quickItems.push({
          id: 'mini',
          icon: Sparkles,
          label: ru.today.quickMini,
          onSelect: () => runAction(() => mark(row.habit.id, 'mini')),
        })
      }
      if (row.status !== 'freeze' && row.canFreeze) {
        quickItems.push({
          id: 'freeze',
          icon: Snowflake,
          label: ru.today.quickFreeze,
          tone: 'text-ring-blue-label',
          onSelect: () => runAction(() => mark(row.habit.id, 'freeze')),
        })
      }
      if (row.status !== 'miss') {
        quickItems.push({
          id: 'skip',
          icon: CircleSlash,
          label: ru.today.quickSkip,
          tone: 'text-label-secondary',
          onSelect: () => setSkipHabitId(row.habit.id),
        })
      }
    }

    const items: ActionMenuItem[] = []
    if (row.yesterdayOpen) {
      items.push({
        id: 'yesterday',
        icon: History,
        label: ru.today.actionYesterday,
        onSelect: () =>
          runAction(async () => {
            await markYesterday(row.habit.id)
            toast(ru.today.yesterdayMarked)
          }),
      })
    }
    items.push({
      id: 'plan',
      icon: LifeBuoy,
      label: ru.today.actionPlan,
      hint: row.paused ? ru.woop.pausedHint : undefined,
      onSelect: () => setDetailsId(row.habit.id),
    })
    items.push({
      id: 'edit',
      icon: Pencil,
      label: ru.today.actionEdit,
      onSelect: () => setEditId(row.habit.id),
    })
    if (row.status !== null) {
      items.push({
        id: 'undo',
        icon: RotateCcw,
        label: ru.today.actionUndo,
        onSelect: () => runAction(() => clearToday(row.habit.id)),
      })
    }
    items.push({
      id: 'archive',
      icon: Archive,
      label: ru.today.actionArchive,
      danger: true,
      dividerBefore: true,
      onSelect: () =>
        runAction(async () => {
          await archive(row.habit.id)
          toast(ru.path.archived, { label: ru.common.undo, run: () => void restore(row.habit.id) })
        }),
    })

    return {
      label: ru.today.tileMore(row.habit.title),
      quickItems: quickItems.length > 0 ? quickItems : undefined,
      items,
    }
  }

  const singleScheduled = view.scheduled.length === 1 && (!showOthers || view.others.length === 0)
  const hasSecondary = view.proposals.length > 0 || Boolean(view.tip)

  const handleCoachAction = (act: CoachAction) => {
    coach.onNudgeAction(act.kind)
    switch (act.kind) {
      case 'openSos':
        navigate('/sos')
        break
      case 'miniHabit':
        void runAction(() => mark(act.habitId, 'mini'))
        break
      case 'levelUp':
        navigate('/plan?tab=habits')
        break
      case 'openThought':
        navigate('/recovery?open=thought')
        break
      case 'openLapseReview':
        navigate('/recovery?open=lapse')
        break
    }
  }

  return (
    <Screen
      title={title}
      compactTitle={ru.screens.today}
      subtitle={subtitle}
      tabbed
      leading={<ProfileButton />}
      trailing={
        <div className="flex items-center">
          <motion.button
            type="button"
            whileTap={m.pressIcon.whileTap}
            transition={m.spring}
            onClick={() => {
              haptic()
              navigate('/sos')
            }}
            aria-label={ru.today.sosOpen}
            className="touch flex items-center justify-center"
          >
            <span className="control-soft flex h-[var(--stride-icon-button)] items-center gap-0.5 rounded-full bg-accent-soft px-1.5 text-caption font-bold text-accent">
              <Icon icon={LifeBuoy} size={18} />
              {ru.today.sosQuick}
            </span>
          </motion.button>
          <ChatButton />
          <AddButton />
        </div>
      }
    >
      <TodayHero
        view={view}
        day={planDay}
        nowStep={nowStep}
        nowReason={nowReason}
        onNowAction={runNowStep}
        onOpenTask={openTask}
      />

      {coach.agentDesk && (
        <AgentDeskCard
          desk={coach.agentDesk}
          onOpenLoop={openLoop}
          onDismissLoop={dismissLoop}
          onAskChat={openChatWith}
          onApplyInstrument={applyInstrument}
          onDismissInstrument={dismissInstrument}
          onUndoAutoAction={undoAutoAction}
          onDismissWeeklyBrief={coach.dismissWeeklyBrief}
          onDiscussWeeklyBrief={(question) => openChatSheet({ prompt: question, mode: 'advisor_strategy' })}
        />
      )}

      {hasOverdueTasks && (
        <OverdueTasksNotice count={planDay.overdue.length} onOpen={() => setOverdueOpen(true)} />
      )}

      {view.habits.length === 0 ? (
        <Card padding={3} className="flex flex-col items-start gap-1.5">
          <h2 className="text-title font-bold">{ru.today.emptyTitle}</h2>
          <p className="text-body text-label-secondary">{ru.today.emptyHint}</p>
          <Button onClick={() => navigate('/habit/new', { state: { source: 'catalog' } })}>{ru.today.emptyAction}</Button>
        </Card>
      ) : (
        <section className="flex flex-col gap-1">
          <SectionTitle>{ru.today.habitsTitle}</SectionTitle>
          <div className="mt-2 grid grid-cols-2 gap-1">
            {view.scheduled.map((row) => (
              <HabitTile
                key={row.habit.id}
                row={row}
                wide={singleScheduled}
                onToggle={() => void view.toggle(row.habit.id)}
                onCount={() => void view.bump(row.habit.id)}
                onOpenDetails={() => setDetailsId(row.habit.id)}
                menu={buildHabitMenu(row)}
              />
            ))}
            {showOthers &&
              view.others.map((row) => (
                <HabitTile
                  key={row.habit.id}
                  row={row}
                  muted
                  onToggle={() => setDetailsId(row.habit.id)}
                  onCount={() => setDetailsId(row.habit.id)}
                  onOpenDetails={() => setDetailsId(row.habit.id)}
                  menu={buildHabitMenu(row)}
                />
              ))}
          </div>
          {view.others.length > 0 && (
            <Button size="small" variant="secondary" className="self-start" aria-expanded={showOthers} onClick={() => setShowOthers((v) => !v)}>
              {showOthers ? ru.today.notTodayHide : ru.today.notTodayShow(view.others.length)}
            </Button>
          )}
        </section>
      )}

      {(view.practice.length > 0 || view.dueCards > 0) && (
        <section className="flex flex-col">
          <SectionTitle>{ru.today.practiceTitle}</SectionTitle>
          <div className="mt-3 grid grid-cols-2 gap-1">
            {view.practice.map(({ skill, stage, done }) => {
              const minutes = view.minutesBySkill[skill.id] ?? 0
              return (
                <EntityTile
                  key={skill.id}
                  wide={view.practice.length === 1 && view.dueCards === 0}
                  flipped={done}
                  color="var(--color-ring-green)"
                  label={`${skill.title}: ${done ? ru.today.practiceDone : ru.today.practiceStart}`}
                  onPress={() => navigate(done ? `/skill/${skill.id}` : `/skill/${skill.id}/session`)}
                  leading={
                    <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
                      <Icon icon={GraduationCap} size={20} />
                    </span>
                  }
                  title={skill.title}
                  meta={<span className="truncate">{`${ru.stages[stage.key]} · ${ru.common.minutes(stage.minutes)}`}</span>}
                  doneMeta={<span className="truncate">{ru.today.practiceTileDone(minutes)}</span>}
                  menu={{
                    label: ru.today.tileMore(skill.title),
                    items: [
                      { id: 'start', icon: Play, label: ru.path.actionStart, onSelect: () => navigate(`/skill/${skill.id}/session`) },
                      { id: 'open', icon: ChevronRight, label: ru.path.actionOpen, onSelect: () => navigate(`/skill/${skill.id}`) },
                    ],
                  }}
                />
              )
            })}
            {view.dueCards > 0 && (
              <EntityTile
                wide={view.practice.length === 0}
                flipped={false}
                color="var(--color-accent)"
                label={`${ru.today.reviewTile}: ${ru.common.cards(view.dueCards)}`}
                onPress={() => setReviewOpen(true)}
                leading={
                  <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
                    <Icon icon={Layers} size={20} />
                  </span>
                }
                title={ru.today.reviewTile}
                meta={<span className="truncate">{ru.common.cards(view.dueCards)}</span>}
              />
            )}
          </div>
        </section>
      )}

      {isUrgentActive && !coach.agentDesk && coach.line ? (
        <CoachNudge
          line={coach.line}
          action={coach.plan?.action ?? null}
          source={coach.source}
          hasInbox={coach.smartBridge.inbox.length > 0}
          onAsk={askAboutLine}
          onAction={handleCoachAction}
          onDismiss={coach.dismissNudge}
        />
      ) : coach.line && !coach.agentDesk && !hasOverdueTasks && !nowReason ? (
        <CoachLine
          line={coach.line}
          source={coach.source}
          bridge={coach.smartBridge.primary}
          hasInbox={coach.smartBridge.inbox.length > 0}
          onAsk={askAboutLine}
          onBridgeApply={handleInlineBridge}
          onBridgeDismiss={coach.dismissBridge}
        />
      ) : null}

      <InstallBanner />

      {hasSecondary && (
        <section className="flex flex-col gap-1">
          <AnimatePresence initial={false}>
            {view.proposals.map(({ habit, action, next }) => (
              <motion.div key={habit.id} layout variants={m.fade} initial="initial" animate="animate" exit="exit" transition={m.spring}>
                <Card className="flex flex-col gap-1.5 border border-accent">
                  <div className="flex items-start gap-1">
                    <Icon icon={Sparkles} className="text-accent" />
                    <p className="text-body">
                      <span className="font-semibold">{habit.title}. </span>
                      {action === 'up' ? ru.today.proposalUp(next) : ru.today.proposalDown(next)}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button className="flex-1" onClick={() => void acceptProposal(habit.id)}>
                      {action === 'up' ? ru.today.proposalAcceptUp : ru.today.proposalAcceptDown}
                    </Button>
                    <Button variant="ghost" onClick={() => void declineProposal(habit.id)}>
                      {ru.common.later}
                    </Button>
                  </div>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>

          {view.tip && (
            <Card padding={1} className="flex items-center gap-1">
              <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
                <Icon icon={Lightbulb} size={20} />
              </span>
              <button
                type="button"
                onClick={() => setTipOpen(true)}
                aria-label={`${ru.today.tipOpen}: ${view.tip.title}`}
                className="touch flex min-w-0 flex-1 flex-col items-stretch py-0.5 text-left"
              >
                <span className="text-caption font-semibold uppercase text-warning">{ru.today.tipTitle}</span>
                <span className="truncate text-body font-semibold">{view.tip.title}</span>
              </button>
              <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
            </Card>
          )}
        </section>
      )}

      <Sheet open={tipOpen} onClose={() => setTipOpen(false)} label={ru.today.tipTitle}>
        {view.tip && (
          <div className="flex flex-col gap-1 px-2 pb-3 pt-1">
            <span className="flex items-center gap-1 text-caption font-semibold uppercase text-warning">
              <Icon icon={Lightbulb} size={16} />
              {ru.today.tipTitle}
            </span>
            <h2 className="text-title font-bold">{view.tip.title}</h2>
            <p className="text-body">{view.tip.body}</p>
            <span className="mt-1 text-caption font-semibold uppercase text-warning">{ru.today.tipWhy}</span>
            <p className="text-body text-label-secondary">{view.tip.why}</p>
          </div>
        )}
      </Sheet>

      <Sheet open={detailsRow !== null} onClose={() => setDetailsId(null)} label={ru.today.actionPlan}>
        {detailsRow && (
          <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
            <h2 className="text-title font-bold">{detailsRow.habit.title}</h2>
            <Card padding={1} className="flex items-center justify-between bg-inset">
              <span className="text-caption text-label-secondary">{detailsRow.historyLabel}</span>
              <HistoryDots marks={detailsRow.history} color={habitColor(detailsRow.habit.color)} />
            </Card>
            <HabitPlan habit={detailsRow.habit} />
            <Button
              variant="secondary"
              onClick={() => {
                setReturnToDetailsId(detailsRow.habit.id)
                setWoopId(detailsRow.habit.id)
                setDetailsId(null)
              }}
            >
              <Icon icon={LifeBuoy} size={20} />
              {ru.woop.action}
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet open={skipRow !== null} onClose={() => setSkipHabitId(null)} label={ru.today.skipAskTitle}>
        {skipRow && (
          <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
            <h2 className="text-title font-bold">{ru.today.skipAskTitle}</h2>
            <p className="text-body text-label-secondary">
              {skipRow.habit.fallback ? ru.today.skipAskFallback(skipRow.habit.fallback) : ru.today.skipAskMini(skipRow.habit.mini)}
            </p>
            <Button
              onClick={() => {
                setSkipHabitId(null)
                runAction(() => mark(skipRow.habit.id, 'mini'))
              }}
            >
              {ru.today.skipAskDoMini}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const habitId = skipRow.habit.id
                setSkipHabitId(null)
                runAction(async () => {
                  await mark(habitId, 'miss')
                  toast(ru.today.tileMissed, { label: ru.common.undo, run: () => void clearToday(habitId) })
                })
              }}
            >
              {ru.today.skipAskConfirm}
            </Button>
          </div>
        )}
      </Sheet>

      <ReviewSheet open={reviewOpen} onClose={() => setReviewOpen(false)} />
      <JournalComposer
        key={reflectionComposer.key}
        open={reflectionComposer.open}
        start={{
          template: 'day',
          mood:
            view.reflection && view.reflection.mood >= 1 && view.reflection.mood <= 5
              ? (view.reflection.mood as JournalScore)
              : undefined,
        }}
        onClose={() => setReflectionComposer((prev) => ({ ...prev, open: false }))}
        onSave={saveEveningReflection}
      />
      <OverdueTasksSheet open={overdueOpen} tasks={planDay.overdue} onClose={() => setOverdueOpen(false)} />
      <HabitEditSheet habit={habits.find((h) => h.id === editId) ?? null} onClose={() => setEditId(null)} />
      <WoopSheet
        habit={habits.find((h) => h.id === woopId) ?? null}
        onClose={() => {
          setWoopId(null)
          setReturnToDetailsId(null)
        }}
        onBack={
          returnToDetailsId
            ? () => {
                const backId = returnToDetailsId
                setWoopId(null)
                setReturnToDetailsId(null)
                setDetailsId(backId)
              }
            : undefined
        }
      />
    </Screen>
  )
}
