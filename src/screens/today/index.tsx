import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Archive,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleSlash,
  GraduationCap,
  History,
  Layers,
  LifeBuoy,
  Lightbulb,
  MoonStar,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Snowflake,
  Sparkles,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import {
  Button,
  Card,
  EntityTile,
  FlipTile,
  Icon,
  RingStack,
  Screen,
  SectionTitle,
  Sheet,
  habitColor,
  type ActionMenuItem,
  type ActionMenuProps,
  type ActionMenuQuickItem,
} from '../../design/components'
import { useMotion } from '../../design/motion'
import { haptic } from '../../design/haptics'
import { openAddSheet } from '../../design/navigation'
import { currentHour, weekday } from '../../engine/dates'
import { useToday, type TodayHabit } from '../../state/today'
import { useHabitStore } from '../../state/habits'
import { useProfileStore } from '../../state/profile'
import { useUiStore } from '../../state/ui'
import { InstallBanner } from '../shell/InstallBanner'
import { HabitTile, HistoryDots } from './HabitTile'
import { WeekStrip } from './WeekStrip'
import { ProfileButton } from '../shell/ProfileButton'
import { CoachLine } from './CoachLine'
import { CoachNudge } from './CoachNudge'
import { CoachChatSheet } from './CoachChatSheet'
import { useCoach, type BridgeViewItem } from '../../state/coach'
import { executeBridgeAction } from '../../state/bridgeExecutor'
import { useCoachAiStore } from '../../state/coachAi'
import { useSyncStore } from '../../state/sync'
import type { CoachAction } from '../../engine/coach'
import { HabitEditSheet } from './HabitEditSheet'
import { WoopSheet } from './WoopSheet'
import { HabitPlan } from './HabitPlan'
import { ReviewSheet } from './ReviewSheet'
import { PlanCard } from './PlanCard'

/** [решение] Вечерняя рефлексия показывается с 17:00 (или если уже записана) — утром вопрос «как прошёл день» не к месту. */
const REFLECTION_FROM_HOUR = 17

function greeting(): string {
  const h = currentHour()
  if (h < 5) return ru.today.greetingNight
  if (h < 12) return ru.today.greetingMorning
  if (h < 18) return ru.today.greetingDay
  return ru.today.greetingEvening
}

/** Содержимое стороны плитки для повторения и вечерней рефлексии. */
function TileFace({ icon, emoji, tone, title, meta }: { icon?: LucideIcon; emoji?: string; tone?: string; title: string; meta: string }) {
  return (
    <>
      {emoji ? (
        <span className="text-[length:var(--stride-text-emoji)] leading-none">{emoji}</span>
      ) : (
        icon && (
          <span className={['flex size-[var(--stride-list-icon)] items-center justify-center rounded-full', tone ?? ''].join(' ')}>
            <Icon icon={icon} size={20} />
          </span>
        )
      )}
      <span className="mt-auto line-clamp-2 text-body font-semibold">{title}</span>
      <span className="truncate text-caption text-label-secondary">{meta}</span>
    </>
  )
}

function RingLegend({ className, label, value }: { className: string; label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className={['text-caption font-semibold', className].join(' ')}>{label}</span>
      <span className="text-body font-semibold tabular-nums">{value}</span>
    </div>
  )
}

export function TodayScreen() {
  const navigate = useNavigate()
  const m = useMotion()
  const view = useToday()
  const coach = useCoach()
  const acceptProposal = useHabitStore((s) => s.acceptProposal)
  const declineProposal = useHabitStore((s) => s.declineProposal)
  const mark = useHabitStore((s) => s.mark)
  const markYesterday = useHabitStore((s) => s.markYesterday)
  const clearToday = useHabitStore((s) => s.clearToday)
  const archive = useHabitStore((s) => s.archive)
  const restore = useHabitStore((s) => s.restore)
  const habits = useHabitStore((s) => s.habits)
  const recordReflection = useProfileStore((s) => s.recordReflection)
  const toast = useUiStore((s) => s.toast)
  const celebrate = useUiStore((s) => s.celebrate)

  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [skipHabitId, setSkipHabitId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [woopId, setWoopId] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [moodOpen, setMoodOpen] = useState(false)
  const [showOthers, setShowOthers] = useState(false)
  const [showSecondary, setShowSecondary] = useState(false)
  const [tipOpen, setTipOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatPrompt, setChatPrompt] = useState<string | null>(null)
  const aiEnabled = useCoachAiStore((s) => Boolean(s.settings?.enabled))
  const hasSession = useSyncStore((s) => Boolean(s.session?.token))
  const canOpenChat = aiEnabled && hasSession

  const openChatWith = (prompt: string | null = null) => {
    setChatPrompt(prompt)
    setChatOpen(true)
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
      .then((res) => {
        if (!res.ok) {
          toast(res.label)
          return
        }
        toast(
          res.label,
          res.undo
            ? {
                label: ru.common.undo,
                run: () => {
                  void res.undo?.().then(() => toast(ru.coachAi.chat.undoneToast))
                },
              }
            : undefined,
        )
      })
      .catch(() => toast(ru.common.saveError))
  }

  const [, mo, d] = view.date.split('-').map(Number)
  const subtitle = ru.today.date(ru.weekdaysLong[weekday(view.date) - 1], d, ru.monthsGenitive[mo - 1])
  const title = greeting()
  const { reflection } = view

  // Черновик заметки живёт в ui-хранилище: написанное до выбора настроения не теряется при уходе с экрана.
  const draft = useUiStore((s) => s.reflectionDraft)
  const setDraft = useUiStore((s) => s.setReflectionDraft)
  const noteText = draft?.date === view.date ? draft.text : (reflection?.note ?? '')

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

  const showReflection = reflection !== null || currentHour() >= REFLECTION_FROM_HOUR
  const singleScheduled = view.scheduled.length === 1 && (!showOthers || view.others.length === 0)
  const isUrgentActive = Boolean(coach.urgent && !coach.dismissed && coach.line)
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
        navigate('/path')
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
      subtitle={subtitle}
      tabbed
      leading={<ProfileButton />}
      trailing={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => openAddSheet()}
            aria-label={ru.add.button}
            className="touch flex items-center justify-center text-accent"
          >
            <Icon icon={Plus} size={24} />
          </button>
          <button
            type="button"
            onClick={() => navigate('/sos')}
            aria-label={ru.today.sosOpen}
            className="touch flex items-center justify-center gap-0.5 rounded-full bg-ring-blue/15 px-1 text-ring-blue-label"
          >
            <Icon icon={LifeBuoy} size={20} />
            <span className="text-caption font-semibold">{ru.today.sosQuick}</span>
          </button>
        </div>
      }
    >
      <PlanCard />

      {isUrgentActive && coach.line ? (
        <CoachNudge
          line={coach.line}
          action={coach.plan?.action ?? null}
          source={coach.source}
          hasInbox={coach.smartBridge.inbox.length > 0}
          onAsk={() => openChatWith(null)}
          onAction={handleCoachAction}
          onDismiss={coach.dismissNudge}
        />
      ) : coach.line ? (
        <CoachLine
          line={coach.line}
          source={coach.source}
          bridge={coach.smartBridge.primary}
          hasInbox={coach.smartBridge.inbox.length > 0}
          onAsk={() => openChatWith(null)}
          onBridgeApply={handleInlineBridge}
          onBridgeDismiss={coach.dismissBridge}
        />
      ) : null}

      <Card padding={2} className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <RingStack
            label={`${ru.today.ringHabits}, ${ru.today.ringPractice}, ${ru.today.ringReflection}`}
            rings={[
              { ...view.rings.red, color: 'var(--color-ring-red)' },
              { ...view.rings.green, color: 'var(--color-ring-green)' },
              { ...view.rings.blue, color: 'var(--color-ring-blue)' },
            ]}
            size={76}
          />
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-2 gap-y-1">
            <RingLegend
              className="text-ring-red-label"
              label={ru.today.ringHabits}
              value={view.rings.red.hasPlan ? ru.today.ringOf(view.doneHabits, view.plannedHabits) : ru.today.ringNothing}
            />
            <RingLegend
              className="text-ring-green-label"
              label={ru.today.ringPractice}
              value={view.rings.green.hasPlan ? ru.today.ringMinutes(view.doneMinutes, view.plannedMinutes) : ru.today.ringNothing}
            />
          </div>
        </div>
        {view.hasWeekHistory && (
          <div className="row-separator pt-2">
            <WeekStrip days={view.week} />
          </div>
        )}
      </Card>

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
            <button type="button" onClick={() => setShowOthers((v) => !v)} className="touch self-start px-1 text-caption font-semibold text-accent">
              {showOthers ? ru.today.notTodayHide : ru.today.notTodayShow(view.others.length)}
            </button>
          )}
        </section>
      )}

      {(view.practice.length > 0 || view.dueCards > 0 || showReflection) && (
        <section className="flex flex-col">
          <SectionTitle>{ru.today.practiceTitle}</SectionTitle>
          <div className="mt-3 grid grid-cols-2 gap-1">
            {view.practice.map(({ skill, stage, done }) => {
              const minutes = view.minutesBySkill[skill.id] ?? 0
              return (
                <EntityTile
                  key={skill.id}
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
              <FlipTile
                flipped={false}
                label={`${ru.today.reviewTile}: ${ru.common.cards(view.dueCards)}`}
                onPress={() => setReviewOpen(true)}
                front={<TileFace icon={Layers} tone="bg-accent/15 text-accent" title={ru.today.reviewTile} meta={ru.common.cards(view.dueCards)} />}
                back={null}
              />
            )}
            {showReflection && (
              <FlipTile
                wide={(view.practice.length + (view.dueCards > 0 ? 1 : 0)) % 2 === 0}
                flipped={reflection !== null}
                color="var(--color-ring-blue)"
                label={ru.today.reflectionTitle}
                onPress={() => setMoodOpen(true)}
                front={<TileFace icon={MoonStar} tone="bg-ring-blue/15 text-ring-blue-label" title={ru.today.reflectionTitle} meta={ru.today.reflectionTileTodo} />}
                back={
                  reflection && (
                    <TileFace
                      emoji={ru.today.moods[reflection.mood - 1]}
                      title={ru.today.reflectionTitle}
                      meta={ru.today.reflectionTileDone(ru.today.moodLabels[reflection.mood - 1])}
                    />
                  )
                }
              />
            )}
          </div>
        </section>
      )}

      <InstallBanner />

      {hasSecondary && (
        <section className="flex flex-col gap-1">
          <button
            type="button"
            aria-expanded={showSecondary}
            aria-controls="today-secondary"
            onClick={() => setShowSecondary((open) => !open)}
            className="touch flex w-full items-center justify-between gap-1 rounded-card bg-fill px-2 py-1 text-left text-body font-semibold"
          >
            <span>{ru.today.secondaryTitle}</span>
            <span className="flex shrink-0 items-center gap-0.5 text-caption font-medium text-label-secondary">
              {view.proposals.length > 0 && ru.today.secondaryCount(view.proposals.length)}
              <Icon icon={showSecondary ? ChevronUp : ChevronDown} size={18} />
            </span>
          </button>
          <div id="today-secondary" hidden={!showSecondary} className="flex flex-col gap-1">
            {showSecondary && (
              <>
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
                    className="touch flex min-w-0 flex-1 flex-col py-0.5 text-left"
                  >
                    <span className="text-caption font-semibold uppercase text-warning">{ru.today.tipTitle}</span>
                    <span className="truncate text-body font-semibold">{view.tip.title}</span>
                  </button>
                  <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
                </Card>
              )}
              </>
            )}
          </div>
        </section>
      )}

      <Sheet open={moodOpen} onClose={() => setMoodOpen(false)} label={ru.today.reflectionTitle}>
        <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
          <div>
            <h2 className="text-title font-bold">{ru.today.reflectionTitle}</h2>
            <p className="text-caption text-label-secondary">{reflection ? ru.today.reflectionDone : ru.today.reflectionHint}</p>
          </div>
          <div className="flex justify-between gap-0.5">
            {ru.today.moods.map((emoji, i) => {
              const mood = i + 1
              const active = reflection?.mood === mood
              return (
                <motion.button
                  key={emoji}
                  type="button"
                  aria-label={ru.today.moodLabels[i]}
                  aria-pressed={active}
                  whileTap={m.press.whileTap}
                  animate={{ scale: active ? 1.12 : 1, opacity: reflection && !active ? 0.45 : 1 }}
                  transition={m.spring}
                  onClick={() => {
                    haptic()
                    void recordReflection(mood, noteText.trim() || null).catch(() => toast(ru.common.saveError))
                  }}
                  className={[
                    'touch flex size-[var(--stride-mood)] items-center justify-center rounded-full text-[length:var(--stride-text-emoji)]',
                    active ? 'bg-ring-blue/25' : 'bg-background',
                  ].join(' ')}
                >
                  {emoji}
                </motion.button>
              )
            })}
          </div>
          {!reflection && noteText.trim() && <p className="text-caption text-label-secondary">{ru.today.reflectionNoteDraft}</p>}
          <input
            className="field bg-background"
            value={noteText}
            onChange={(e) => setDraft(view.date, e.target.value)}
            placeholder={ru.today.reflectionNotePlaceholder}
            onBlur={() => {
              if (reflection && noteText.trim() !== (reflection.note ?? '')) {
                void recordReflection(reflection.mood, noteText.trim() || null).catch(() => toast(ru.common.saveError))
              }
            }}
          />
          <Button onClick={() => setMoodOpen(false)} disabled={reflection === null}>
            {ru.common.done}
          </Button>
        </div>
      </Sheet>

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
            <Card padding={1} className="flex items-center justify-between bg-background">
              <span className="text-caption text-label-secondary">{detailsRow.historyLabel}</span>
              <HistoryDots marks={detailsRow.history} color={habitColor(detailsRow.habit.color)} />
            </Card>
            <HabitPlan habit={detailsRow.habit} />
            <Button
              variant="secondary"
              className="bg-background"
              onClick={() => {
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
              className="bg-background text-label"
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
      <CoachChatSheet
        open={chatOpen}
        onClose={() => {
          setChatOpen(false)
          setChatPrompt(null)
        }}
        brief={coach.brief}
        snapshot={coach.chatSnapshot}
        inbox={coach.smartBridge.inbox}
        chips={coach.smartBridge.chips}
        canUseAi={canOpenChat}
        initialPrompt={chatPrompt}
        onNavigate={(to) => navigate(to)}
        onRecordBridgeEvent={coach.recordBridgeEvent}
      />
      <HabitEditSheet habit={habits.find((h) => h.id === editId) ?? null} onClose={() => setEditId(null)} />
      <WoopSheet habit={habits.find((h) => h.id === woopId) ?? null} onClose={() => setWoopId(null)} />
    </Screen>
  )
}
