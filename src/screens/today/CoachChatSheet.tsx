import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  Compass,
  Eye,
  HeartHandshake,
  ListChecks,
  MessageCircle,
  NotebookPen,
  Pin,
  RotateCcw,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, Icon, Sheet } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { ChatThoughtContext } from '../../design/navigation'
import type { CoachChatMessage, CoachThoughtPayload } from '../../db/coach'
import type {
  AiBridgeProposal,
  BridgeAction,
  BridgeDomain,
  ChatChipKind,
  ChatSnapshotV2,
  CoachBriefV1,
  CoachMemoryCategory,
} from '../../engine/coach'
import { detectCrisis } from '../../engine/coach/crisis'
import type { BridgeViewItem } from '../../state/coach'
import { executeBridgeAction, type BridgeCreatedTarget } from '../../state/bridgeExecutor'
import { useCoachAiStore } from '../../state/coachAi'
import { MAX_COACH_MEMORY, useCoachMemoryStore, type StoredChatTurn } from '../../state/coachMemory'
import { useRecoveryStore } from '../../state/recovery'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { CrisisCard } from '../plan/CrisisCard'

const MAX_USER_TURNS = 24

const MANUAL_MEMORY_CATS: readonly CoachMemoryCategory[] = [
  'like',
  'dislike',
  'character',
  'schedule',
  'trigger',
  'tactic',
]

const DOMAIN_STYLE: Record<BridgeDomain, { icon: LucideIcon; tone: string }> = {
  today: { icon: Sparkles, tone: 'bg-accent/15 text-accent' },
  plan: { icon: ListChecks, tone: 'bg-warning/15 text-warning' },
  path: { icon: Target, tone: 'bg-ring-green/15 text-ring-green-label' },
  recovery: { icon: Shield, tone: 'bg-ring-blue/15 text-ring-blue-label' },
}

const CHIP_ICON: Record<ChatChipKind, LucideIcon> = {
  lightenDay: HeartHandshake,
  splitStuckTask: ListChecks,
  protectEvening: ShieldCheck,
  habitForGoal: Sparkles,
  skillCards: BookOpen,
  anchorRoutine: Compass,
  reviewDay: Sparkles,
  planGoal: Target,
  makeCopingCard: Shield,
  analyzeThought: NotebookPen,
}

interface ProposalState {
  status: 'idle' | 'busy' | 'done'
  undo?: () => Promise<void>
  target?: BridgeCreatedTarget
}

export interface CoachChatPanelProps {
  active: boolean
  variant?: 'page' | 'sheet'
  memoryOpen?: boolean
  onToggleMemory?: () => void
  onClose?: () => void
  brief: CoachBriefV1 | null
  snapshot: ChatSnapshotV2
  inbox: BridgeViewItem[]
  chips: ChatChipKind[]
  canUseAi: boolean
  initialPrompt?: string | null
  thoughtContext?: ChatThoughtContext | null
  onNavigate: (to: string) => void
  onRecordBridgeEvent: (event: 'bridge_applied' | 'bridge_undone' | 'bridge_dismissed', actionKind: string) => void
}

export interface CoachChatSheetProps {
  open: boolean
  onClose: () => void
  brief: CoachBriefV1 | null
  snapshot: ChatSnapshotV2
  inbox: BridgeViewItem[]
  chips: ChatChipKind[]
  canUseAi: boolean
  initialPrompt?: string | null
  thoughtContext?: ChatThoughtContext | null
  onNavigate: (to: string) => void
  onRecordBridgeEvent: (event: 'bridge_applied' | 'bridge_undone' | 'bridge_dismissed', actionKind: string) => void
}

function countPending(
  proposals: readonly AiBridgeProposal[] | undefined,
  states: Record<string, ProposalState>,
): number {
  if (!proposals) return 0
  let count = 0
  for (const p of proposals) {
    if (states[p.id]?.status !== 'done') count += 1
  }
  return count
}

function withoutSavedNote(
  list: ReadonlyArray<{ id: string; text: string }> | undefined,
  noteId: string,
): Array<{ id: string; text: string }> | undefined {
  if (!list) return undefined
  const next: Array<{ id: string; text: string }> = []
  for (const n of list) {
    if (n.id !== noteId) next.push(n)
  }
  return next
}

function editDetails(action: BridgeAction, snapshot: ChatSnapshotV2): string[] {
  const fields = ru.coachAi.chat.editFields
  const values = ru.coachAi.chat.editValues
  const details: string[] = []
  const add = (label: string, value: string) => details.push(`${label}: ${value}`)
  const formatDay = (date: string | null) =>
    date ? formatDate(date, Number(date.slice(0, 4))) : values.noDate
  const formatTime = (time: string | null) => time ?? values.noTime
  const formatDays = (days: readonly number[]) => days.map((day) => ru.weekdaysShort[day - 1]).join(', ')

  if (action.kind === 'update_task') {
    const target = snapshot.tasks.find((task) => task.id === action.taskId)?.title
    if (target) add(ru.coachAi.chat.editTarget, target)
    const patch = action.patch
    if (patch.title !== undefined) add(fields.title, patch.title)
    if (patch.date !== undefined) add(fields.date, formatDay(patch.date))
    if (patch.time !== undefined) add(fields.time, formatTime(patch.time))
    if (patch.durationMin !== undefined) add(fields.duration, patch.durationMin === null ? values.noDuration : values.minutes(patch.durationMin))
    if (patch.priority !== undefined) add(fields.priority, [values.highPriority, values.normalPriority, values.lowPriority][patch.priority - 1])
    if (patch.goalId !== undefined) {
      add(fields.goal, patch.goalId ? snapshot.goals.find((goal) => goal.id === patch.goalId)?.title ?? values.noGoal : values.noGoal)
    }
  } else if (action.kind === 'update_habit') {
    const target = snapshot.habits.find((habit) => habit.id === action.habitId)?.title
    if (target) add(ru.coachAi.chat.editTarget, target)
    const patch = action.patch
    if (patch.title !== undefined) add(fields.title, patch.title)
    if (patch.time !== undefined) add(fields.time, formatTime(patch.time))
    if (patch.days !== undefined) add(fields.days, formatDays(patch.days))
    if (patch.anchor !== undefined) add(fields.anchor, patch.anchor ?? values.noAnchor)
    if (patch.level !== undefined) add(fields.level, values.level(patch.level + 1))
    if (patch.fallback !== undefined) add(fields.fallback, patch.fallback ?? values.noFallback)
    if (patch.obstacle !== undefined) add(fields.obstacle, patch.obstacle ?? values.noObstacle)
  } else if (action.kind === 'update_goal') {
    const target = snapshot.goals.find((goal) => goal.id === action.goalId)?.title
    if (target) add(ru.coachAi.chat.editTarget, target)
    const patch = action.patch
    if (patch.title !== undefined) add(fields.title, patch.title)
    if (patch.why !== undefined) add(fields.why, patch.why ?? values.noWhy)
    if (patch.targetDate !== undefined) add(fields.date, formatDay(patch.targetDate))
  } else if (action.kind === 'update_skill') {
    const target = snapshot.skills.find((skill) => skill.id === action.skillId)?.title
    if (target) add(ru.coachAi.chat.editTarget, target)
    const patch = action.patch
    if (patch.title !== undefined) add(fields.title, patch.title)
    if (patch.goal !== undefined) add(fields.goal, patch.goal)
    if (patch.days !== undefined) add(fields.days, formatDays(patch.days))
    if (patch.minutesPerSession !== undefined) add(fields.minutes, values.minutes(patch.minutesPerSession))
    if (patch.stageWeeks !== undefined) add(fields.stageWeeks, values.weeks(patch.stageWeeks))
  }
  return details
}

function ActionProposalCard({
  domain,
  action,
  snapshot,
  title,
  ctaLabel,
  state,
  onApply,
  onUndo,
  onInspect,
}: {
  domain: BridgeDomain
  action: BridgeAction
  snapshot: ChatSnapshotV2
  title: string
  ctaLabel: string
  state: ProposalState
  onApply: () => void
  onUndo: () => void
  onInspect?: () => void
}) {
  const m = useMotion()
  const cfg = DOMAIN_STYLE[domain]
  const details = editDetails(action, snapshot)
  const isEdit = action.kind === 'update_task' || action.kind === 'update_habit' || action.kind === 'update_goal' || action.kind === 'update_skill'
  return (
    <motion.div
      variants={m.chipPop}
      initial="initial"
      animate="animate"
      transition={m.spring}
      className="surface flex w-full max-w-sm flex-col gap-1 rounded-card px-2 py-1 shadow-sm"
    >
      <div className="flex min-w-0 items-start gap-1">
        <span
          className={[
            'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full',
            cfg.tone,
          ].join(' ')}
        >
          <Icon icon={cfg.icon} size={12} />
        </span>
        <span className="min-w-0 flex-1 break-words text-caption font-semibold leading-tight text-label">
          {title}
        </span>
      </div>
      {details.length > 0 && (
        <p className="break-words text-caption leading-snug text-label-secondary">
          <span className="font-semibold">{ru.coachAi.chat.editDetails}: </span>
          {details.join(' · ')}
        </p>
      )}
      {state.status === 'done' ? (
        <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
          <span className="inline-flex items-center gap-0.5 rounded-full bg-ring-green/15 px-1.5 py-0.5 text-tab-label font-semibold text-ring-green-label">
            <Icon icon={Check} size={12} />
            <span>{ru.coachAi.chat.applied}</span>
          </span>
          {(state.target || state.undo) && (
            <div className="flex shrink-0 items-center gap-1">
              {state.target && onInspect && (
                <motion.button
                  type="button"
                  whileTap={m.pressIcon.whileTap}
                  transition={m.spring}
                  onClick={() => {
                    haptic()
                    onInspect()
                  }}
                  aria-label={ru.coachAi.chat.inspectAdded}
                  className="flex size-[var(--stride-touch)] items-center justify-center rounded-full bg-accent/12 text-accent"
                >
                  <Icon icon={Eye} size={12} />
                </motion.button>
              )}
              {state.undo && (
                <motion.button
                  type="button"
                  whileTap={m.pressIcon.whileTap}
                  transition={m.spring}
                  onClick={() => {
                    haptic()
                    onUndo()
                  }}
                  aria-label={isEdit ? ru.coachAi.chat.undoEdit : ru.coachAi.chat.deleteAdded}
                  className="flex size-[var(--stride-touch)] items-center justify-center rounded-full bg-danger/10 text-danger"
                >
                  <Icon icon={isEdit ? RotateCcw : Trash2} size={12} />
                </motion.button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex justify-end pt-0.5">
          <motion.button
            type="button"
            disabled={state.status === 'busy'}
            whileTap={state.status === 'busy' ? undefined : m.press.whileTap}
            transition={m.spring}
            onClick={() => {
              haptic()
              onApply()
            }}
            className="inline-flex min-h-[var(--stride-touch)] min-w-[var(--stride-touch)] items-center justify-center rounded-full bg-accent px-3 py-1 text-tab-label font-medium text-on-accent shadow-sm disabled:opacity-40"
          >
            {state.status === 'busy' ? '…' : ctaLabel}
          </motion.button>
        </div>
      )}
    </motion.div>
  )
}

/** Интерактивная панель Чат-Диспетчера V2: работает как на отдельной вкладке, так и на весь экран в шторке. */
export function CoachChatPanel({
  active,
  variant = 'sheet',
  memoryOpen: controlledMemoryOpen,
  onToggleMemory,
  onClose,
  brief,
  snapshot,
  inbox,
  chips,
  canUseAi,
  initialPrompt = null,
  thoughtContext = null,
  onNavigate,
  onRecordBridgeEvent,
}: CoachChatPanelProps) {
  const m = useMotion()
  const token = useSyncStore((s) => s.session?.token ?? null)
  const recoveryPlan = useRecoveryStore((s) => s.plan)
  const sendChatTurn = useCoachAiStore((s) => s.sendChatTurn)
  const toast = useUiStore((s) => s.toast)

  const memoryNotes = useCoachMemoryStore((s) => s.notes)
  const turns = useCoachMemoryStore((s) => s.chatTurns)
  const setTurns = useCoachMemoryStore((s) => s.setChatTurns)
  const clearChatHistory = useCoachMemoryStore((s) => s.clearChatHistory)
  const addNote = useCoachMemoryStore((s) => s.addNote)
  const applyMemoryUpdates = useCoachMemoryStore((s) => s.applyMemoryUpdates)
  const removeNote = useCoachMemoryStore((s) => s.removeNote)
  const clearMemory = useCoachMemoryStore((s) => s.clearMemory)

  const [sessionTurnCount, setSessionTurnCount] = useState(0)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [crisisActive, setCrisisActive] = useState(false)
  const [localMemoryOpen, setLocalMemoryOpen] = useState(false)
  const [newMemoryDraft, setNewMemoryDraft] = useState('')
  const [manualCategory, setManualCategory] = useState<CoachMemoryCategory>('like')
  const [proposalStates, setProposalStates] = useState<Record<string, ProposalState>>({})

  const memoryOpen = controlledMemoryOpen ?? localMemoryOpen
  const toggleMemory = onToggleMemory ?? (() => setLocalMemoryOpen((v) => !v))

  const abortRef = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const lastSeedRef = useRef<string | null>(null)
  const thoughtSentRef = useRef(false)
  const seqRef = useRef(1)

  useEffect(() => {
    thoughtSentRef.current = false
  }, [thoughtContext])

  useEffect(() => {
    if (!active) {
      abortRef.current?.abort()
      abortRef.current = null
      lastSeedRef.current = null
      thoughtSentRef.current = false
      return
    }
    if (variant === 'sheet') {
      setSessionTurnCount(0)
      setDraft('')
      setSending(false)
      setCrisisActive(false)
      setLocalMemoryOpen(false)
      setNewMemoryDraft('')
      thoughtSentRef.current = false
    }
  }, [active, variant])

  useEffect(() => {
    if (active && !memoryOpen) bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [active, memoryOpen, turns.length, sending])

  const sendMessageText = async (rawText: string) => {
    const clean = rawText.trim()
    if (clean.length < 2 || sending || sessionTurnCount >= MAX_USER_TURNS || !token || !canUseAi) return

    const attachThought: CoachThoughtPayload | null =
      thoughtContext && !thoughtSentRef.current
        ? {
            date: thoughtContext.date,
            situation: thoughtContext.situation,
            automaticThought: thoughtContext.automaticThought,
            emotions: thoughtContext.emotions,
            ...(thoughtContext.distortions?.length ? { distortions: thoughtContext.distortions } : {}),
          }
        : null

    const crisisText = attachThought
      ? `${clean} ${attachThought.situation} ${attachThought.automaticThought} ${attachThought.emotions}`
      : clean
    if (detectCrisis(crisisText, ru.coachAi.lexicon.crisis)) {
      setCrisisActive(true)
      return
    }

    const historyPayload: CoachChatMessage[] = turns.slice(-8).map((t) => ({ role: t.role, text: t.text }))
    const userItem: StoredChatTurn = { id: `u-${Date.now()}-${seqRef.current++}`, role: 'user', text: clean }
    setTurns((prev) => [...prev, userItem])
    setSessionTurnCount((c) => c + 1)
    setDraft('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    setSending(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await sendChatTurn(
        {
          message: clean,
          history: historyPayload,
          brief,
          snapshot,
          ...(attachThought ? { thoughtContext: attachThought } : {}),
        },
        token,
        controller.signal,
      )
      if (res?.crisis) {
        setCrisisActive(true)
        return
      }
      if (res?.reply) {
        if (attachThought) thoughtSentRef.current = true
        let savedNotes: Array<{ id: string; text: string }> = []
        if (res.memoryUpdates && res.memoryUpdates.length > 0) {
          savedNotes = applyMemoryUpdates(res.memoryUpdates).map((u) => ({ id: u.id, text: u.text }))
        } else if (res.memoryNote) {
          const noteId = addNote(res.memoryNote.category, res.memoryNote.text, 'chat')
          if (noteId) savedNotes = [{ id: noteId, text: res.memoryNote.text }]
        }
        const turnIdx = seqRef.current++
        const proposals = (res.proposals ?? []).map((p, idx) => ({ ...p, id: `ai-${Date.now()}-${turnIdx}-${idx}` }))
        setTurns((prev) => [
          ...prev,
          { id: `a-${Date.now()}-${turnIdx}`, role: 'assistant', text: res.reply!, proposals, savedNotes },
        ])
      } else {
        toast(ru.coachAi.chat.error)
      }
    } catch (err: unknown) {
      if (!controller.signal.aborted) {
        const isRateLimit =
          (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 429) ||
          (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'coach-rate-limited')
        toast(isRateLimit ? ru.coachAi.chat.rateLimited : ru.coachAi.chat.error)
      }
    } finally {
      setSending(false)
      abortRef.current = null
    }
  }

  useEffect(() => {
    if (!active || !initialPrompt || !canUseAi || lastSeedRef.current === initialPrompt) return
    lastSeedRef.current = initialPrompt
    void sendMessageText(initialPrompt)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, initialPrompt, canUseAi])

  const runProposal = async (key: string, action: BridgeAction, bridgeId?: string) => {
    setProposalStates((prev) => ({ ...prev, [key]: { status: 'busy' } }))
    try {
      const res = await executeBridgeAction(action, {
        bridgeId,
        onNavigate: (to) => {
          onClose?.()
          onNavigate(to)
        },
        onTelemetry: onRecordBridgeEvent,
      })
      if (res.ok) {
        setProposalStates((prev) => ({
          ...prev,
          [key]: { status: 'done', undo: res.undo, target: res.target },
        }))
        toast(res.label)
      } else {
        setProposalStates((prev) => ({ ...prev, [key]: { status: 'idle' } }))
        toast(res.label)
      }
    } catch {
      setProposalStates((prev) => ({ ...prev, [key]: { status: 'idle' } }))
      toast(ru.common.saveError)
    }
  }

  const runUndo = async (key: string) => {
    const current = proposalStates[key]
    if (!current?.undo) return
    setProposalStates((prev) => ({ ...prev, [key]: { status: 'busy' } }))
    try {
      await current.undo()
      setProposalStates((prev) => ({ ...prev, [key]: { status: 'idle' } }))
      toast(ru.coachAi.chat.undoneToast)
    } catch {
      setProposalStates((prev) => ({ ...prev, [key]: current }))
      toast(ru.common.saveError)
    }
  }

  const runInboxItem = (item: BridgeViewItem) => {
    if (item.chatSeedPrompt && canUseAi) {
      void sendMessageText(item.chatSeedPrompt)
      return
    }
    void runProposal(`inbox:${item.id}`, item.action, item.id)
  }

  const runAllInTurn = async (turn: StoredChatTurn) => {
    if (!turn.proposals) return
    let appliedCount = 0
    for (const p of turn.proposals) {
      const st = proposalStates[p.id]
      if (!st || st.status === 'idle') {
        await runProposal(p.id, p.action)
        appliedCount += 1
      }
    }
    if (appliedCount > 0) {
      setTurns((prev) => [
        ...prev,
        {
          id: `batch-report:${Date.now()}`,
          role: 'assistant',
          text: ru.coachAi.chat.batchDone(appliedCount),
        },
      ])
    }
  }

  const handleRemoveSavedNote = (turnId: string, noteId: string) => {
    removeNote(noteId)
    setTurns((prev) =>
      prev.map((t) => (t.id === turnId ? { ...t, savedNotes: withoutSavedNote(t.savedNotes, noteId) } : t)),
    )
  }

  const handleAddManualMemory = () => {
    const clean = newMemoryDraft.trim()
    if (clean.length < 3) return
    const created = addNote(manualCategory, clean, 'user')
    if (created) setNewMemoryDraft('')
  }

  const limitReached = sessionTurnCount >= MAX_USER_TURNS

  const renderChipPills = () => {
    if (!canUseAi || sending || limitReached || chips.length === 0) return null
    return (
      <div className="agenda-filter-scroll -mx-0.5 flex gap-1 overflow-x-auto px-0.5 pt-0.5">
        {chips.map((kind) => {
          const ChipIcon = CHIP_ICON[kind]
          return (
            <motion.button
              key={kind}
              type="button"
              disabled={sending}
              whileTap={m.press.whileTap}
              transition={m.spring}
              onClick={() => {
                haptic()
                void sendMessageText(ru.coachAi.chat.chips[kind].prompt)
              }}
              className="touch flex shrink-0 items-center gap-1 rounded-full bg-fill/75 px-2 text-caption font-medium text-label"
            >
              <Icon icon={ChipIcon} size={14} className="shrink-0 text-accent" />
              <span>{ru.coachAi.chat.chips[kind].label}</span>
            </motion.button>
          )
        })}
      </div>
    )
  }

  const inspectTarget = (target: BridgeCreatedTarget) => {
    onClose?.()
    onNavigate(target.route)
  }

  return (
    <div
      className={
        variant === 'sheet'
          ? 'flex min-h-0 flex-1 flex-col justify-between gap-1.5'
          : 'flex min-h-[58dvh] flex-col justify-between gap-1.5'
      }
    >
      {variant === 'sheet' && (
        <div className="flex shrink-0 items-center justify-between gap-1">
          <div className="flex min-w-0 items-center gap-1.5">
            {memoryOpen && (
              <motion.button
                type="button"
                whileTap={m.pressIcon.whileTap}
                transition={m.spring}
                onClick={() => {
                  haptic()
                  toggleMemory()
                }}
                aria-label={ru.common.back}
                className="touch flex size-7 items-center justify-center rounded-full bg-fill text-label-secondary"
              >
                <Icon icon={ChevronLeft} size={18} />
              </motion.button>
            )}
            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
              <Icon icon={memoryOpen ? Brain : MessageCircle} size={20} />
            </span>
            <h2 className="truncate text-title font-bold">
              {memoryOpen ? ru.coachAi.chat.memoryTitle : ru.coachAi.chat.title}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!memoryOpen && turns.length > 0 && (
              <motion.button
                type="button"
                whileTap={m.pressIcon.whileTap}
                transition={m.spring}
                onClick={() => {
                  haptic()
                  clearChatHistory()
                  setProposalStates({})
                  setSessionTurnCount(0)
                }}
                aria-label={ru.coachAi.chat.clearChat}
                className="touch flex size-[var(--stride-touch)] items-center justify-center rounded-full bg-fill text-label-secondary"
              >
                <Icon icon={RotateCcw} size={17} />
              </motion.button>
            )}
            <motion.button
              type="button"
              whileTap={m.press.whileTap}
              transition={m.spring}
              onClick={() => {
                haptic()
                toggleMemory()
              }}
              aria-pressed={memoryOpen}
              className={[
                'touch flex shrink-0 items-center gap-0.5 rounded-full px-1.5 text-caption font-semibold transition-colors',
                memoryOpen ? 'bg-accent text-on-accent' : 'bg-fill text-accent',
              ].join(' ')}
            >
              <Icon icon={Brain} size={15} />
              <span>{ru.coachAi.chat.memoryButton(memoryNotes.length, MAX_COACH_MEMORY)}</span>
            </motion.button>
          </div>
        </div>
      )}

      {memoryOpen ? (
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-1.5">
          <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto py-0.5">
            {variant === 'page' && (
              <div className="px-0.5">
                <h2 className="text-title font-bold">{ru.coachAi.chat.memoryTitle}</h2>
                <p className="text-caption text-label-secondary">{ru.coachAi.chat.memoryHint}</p>
              </div>
            )}
            {memoryNotes.length === 0 ? (
              <Card padding={2}>
                <p className="text-body text-label-secondary">{ru.coachAi.chat.memoryEmpty}</p>
              </Card>
            ) : (
              <Card padding={1} className="flex flex-col">
                {memoryNotes.map((note, idx) => (
                  <div
                    key={note.id}
                    className={[
                      'flex items-start justify-between gap-1 p-1',
                      idx > 0 ? 'row-separator' : '',
                    ].join(' ')}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-1 text-caption font-semibold text-label-secondary">
                        <span>{ru.coachAi.chat.memoryCategories[note.category]}</span>
                        {note.source === 'auto' && <span>· {ru.coachAi.chat.memoryAutoBadge}</span>}
                        {note.evidenceCount && note.evidenceCount > 1 && (
                          <span className="rounded-full bg-accent/15 px-1 text-accent">
                            {ru.coachAi.chat.memoryEvidence(note.evidenceCount)}
                          </span>
                        )}
                        {note.contradictsId && (
                          <span className="rounded-full bg-warning/15 px-1 text-warning">
                            {ru.coachAi.chat.memoryContradictionBadge}
                          </span>
                        )}
                      </div>
                      <span className="text-body leading-snug text-label">{note.text}</span>
                      {note.reasoning && (
                        <span className="text-caption leading-snug text-label-secondary">{note.reasoning}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeNote(note.id)}
                      aria-label={ru.coachAi.chat.removeNote}
                      className="touch flex shrink-0 items-center justify-center text-label-secondary"
                    >
                      <Icon icon={Trash2} size={16} />
                    </button>
                  </div>
                ))}
              </Card>
            )}
          </div>
          <div className="mt-auto flex shrink-0 flex-col gap-1 border-t border-separator/40 pt-1">
            <div className="flex flex-wrap gap-1" role="group" aria-label={ru.coachAi.chat.memoryCategoryLabel}>
              {MANUAL_MEMORY_CATS.map((cat) => {
                const activeCat = manualCategory === cat
                return (
                  <motion.button
                    key={cat}
                    type="button"
                    aria-pressed={activeCat}
                    whileTap={m.press.whileTap}
                    transition={m.spring}
                    onClick={() => {
                      haptic()
                      setManualCategory(cat)
                    }}
                    className={[
                      'touch rounded-full px-1.5 text-caption font-semibold transition-colors',
                      activeCat
                        ? 'bg-accent text-on-accent'
                        : 'border border-separator bg-card text-label-secondary',
                    ].join(' ')}
                  >
                    {ru.coachAi.chat.memoryCategories[cat]}
                  </motion.button>
                )
              })}
            </div>
            <form
              className="surface flex items-center gap-1 rounded-card p-1"
              onSubmit={(e) => {
                e.preventDefault()
                handleAddManualMemory()
              }}
            >
              <input
                style={{ fontSize: '16px' }}
                className="min-h-[var(--stride-touch)] flex-1 bg-transparent px-1 outline-none"
                maxLength={140}
                value={newMemoryDraft}
                onChange={(e) => setNewMemoryDraft(e.target.value)}
                placeholder={ru.coachAi.chat.memoryPlaceholder}
                aria-label={ru.coachAi.chat.memoryPlaceholder}
              />
              <Button type="submit" disabled={newMemoryDraft.trim().length < 3}>
                {ru.coachAi.chat.memoryAdd}
              </Button>
            </form>
            {memoryNotes.length > 0 && (
              <Button variant="ghost" onClick={clearMemory}>
                {ru.coachAi.chat.memoryClear}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          {crisisActive && (
            <CrisisCard supportContact={recoveryPlan.supportContact} onClose={() => setCrisisActive(false)} />
          )}

          <div
            className={
              variant === 'sheet'
                ? 'flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto py-0.5'
                : 'flex flex-1 flex-col gap-1.5 py-0.5'
            }
          >
            {thoughtContext && (
              <div className="surface flex max-w-[92%] flex-col gap-0.5 self-start rounded-card px-2 py-1.5">
                <span className="text-caption font-semibold text-accent">
                  {ru.coachAi.chat.attachedThoughtTitle(
                    formatDate(thoughtContext.date, Number(thoughtContext.date.slice(0, 4))),
                  )}
                </span>
                <p className="text-sm font-medium leading-snug text-label">
                  {thoughtContext.automaticThought || thoughtContext.situation}
                </p>
                {thoughtContext.emotions && (
                  <p className="text-caption text-label-secondary">{thoughtContext.emotions}</p>
                )}
              </div>
            )}

            <div className="flex max-w-[94%] flex-col gap-1 self-start">
              {inbox.length > 0 ? (
                <div className="surface flex flex-col gap-1 rounded-card p-1.5">
                  <p className="px-0.5 text-caption font-semibold text-label-secondary">
                    {ru.coachAi.chat.inboxIntro(inbox.length)}
                  </p>
                  {inbox.map((item) => {
                    const key = `inbox:${item.id}`
                    const st = proposalStates[key] ?? { status: 'idle' }
                    return (
                      <ActionProposalCard
                        key={item.id}
                        domain={item.domain}
                        action={item.action}
                        snapshot={snapshot}
                        title={item.title}
                        ctaLabel={item.ctaLabel}
                        state={st}
                        onApply={() => runInboxItem(item)}
                        onUndo={() => void runUndo(key)}
                        onInspect={st.target ? () => inspectTarget(st.target!) : undefined}
                      />
                    )
                  })}
                </div>
              ) : (
                <div className="surface rounded-card px-2 py-1.5 text-sm leading-snug text-label">
                  <p>{ru.coachAi.chat.greeting}</p>
                </div>
              )}
            </div>

            <AnimatePresence initial={false}>
              {turns.map((turn) => {
                const pendingCount = countPending(turn.proposals, proposalStates)
                if (turn.role === 'user') {
                  return (
                    <motion.div
                      key={turn.id}
                      variants={m.bubbleUser}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      transition={m.spring}
                      className="max-w-[85%] self-end rounded-card bg-accent px-2 py-1.5 text-sm leading-snug text-on-accent"
                    >
                      <p>{turn.text}</p>
                    </motion.div>
                  )
                }
                return (
                  <motion.div
                    key={turn.id}
                    variants={m.bubbleAssistant}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    transition={m.spring}
                    className="flex max-w-[94%] flex-col gap-1 self-start"
                  >
                    <div className="surface flex flex-col gap-1.5 rounded-card px-2 py-1.5 text-sm leading-snug text-label">
                      <p>{turn.text}</p>
                      {turn.proposals && turn.proposals.length > 0 && (
                        <div className="flex flex-col gap-1 pt-0.5">
                          {turn.proposals.map((p) => {
                            const st = proposalStates[p.id] ?? { status: 'idle' }
                            return (
                              <ActionProposalCard
                                key={p.id}
                                domain={p.domain}
                                action={p.action}
                                snapshot={snapshot}
                                title={p.title}
                                ctaLabel={p.ctaLabel}
                                state={st}
                                onApply={() => void runProposal(p.id, p.action)}
                                onUndo={() => void runUndo(p.id)}
                                onInspect={st.target ? () => inspectTarget(st.target!) : undefined}
                              />
                            )
                          })}
                          {turn.proposals.length >= 2 && pendingCount >= 2 && (
                            <motion.button
                              type="button"
                              whileTap={m.press.whileTap}
                              transition={m.spring}
                              onClick={() => {
                                haptic()
                                void runAllInTurn(turn)
                              }}
                              className="touch self-start px-1 text-caption font-semibold text-accent"
                            >
                              {ru.coachAi.chat.applyAll(pendingCount)}
                            </motion.button>
                          )}
                        </div>
                      )}
                      {turn.savedNotes &&
                        turn.savedNotes.map((sn) => (
                          <div
                            key={sn.id}
                            className="row-separator flex items-center justify-between gap-1 pt-1 text-caption text-label-secondary"
                          >
                            <span className="flex min-w-0 items-center gap-0.5">
                              <Icon icon={Pin} size={13} className="shrink-0 text-accent" />
                              <span className="truncate">{ru.coachAi.chat.remembered(sn.text)}</span>
                            </span>
                            <motion.button
                              type="button"
                              whileTap={m.press.whileTap}
                              transition={m.spring}
                              onClick={() => {
                                haptic()
                                handleRemoveSavedNote(turn.id, sn.id)
                              }}
                              className="touch shrink-0 px-1 font-semibold text-accent"
                            >
                              {ru.coachAi.chat.removeNote}
                            </motion.button>
                          </div>
                        ))}
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>

            {sending && (
              <motion.div
                variants={m.bubbleAssistant}
                initial="initial"
                animate="animate"
                transition={m.spring}
                className="surface flex items-center gap-1.5 self-start rounded-card px-2 py-1.5 text-caption text-label-secondary"
              >
                <span className="flex items-center gap-0.5" aria-hidden="true">
                  {[0, 1, 2].map((dot) => (
                    <motion.span
                      key={dot}
                      className="size-1.5 rounded-full bg-accent"
                      animate={m.reduced ? undefined : { opacity: [0.35, 1, 0.35], y: [0, -3, 0] }}
                      transition={
                        m.reduced
                          ? undefined
                          : { duration: 0.9, repeat: Infinity, delay: dot * 0.16, ease: 'easeInOut' }
                      }
                    />
                  ))}
                </span>
                <span>{ru.coachAi.chat.thinking}</span>
              </motion.div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="mt-auto flex shrink-0 flex-col gap-1 border-t border-separator/40 pt-1.5">
            {canUseAi ? (
              limitReached ? (
                <Card padding={2}>
                  <p className="text-caption text-label-secondary">{ru.coachAi.chat.limitReached}</p>
                </Card>
              ) : (
                <form
                  className="surface flex items-center gap-1 rounded-card p-1"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void sendMessageText(draft)
                  }}
                >
                  <textarea
                    ref={textareaRef}
                    style={{ fontSize: '16px', touchAction: 'manipulation' }}
                    className="min-h-[var(--stride-touch)] max-h-24 flex-1 resize-none bg-transparent px-1 py-1.5 text-base leading-snug outline-none"
                    rows={1}
                    maxLength={400}
                    value={draft}
                    onChange={(e) => {
                      const val = e.target.value
                      setDraft(val)
                      const el = e.target
                      if (el.scrollHeight > el.clientHeight || val.includes('\n') || val.length === 0) {
                        el.style.height = 'auto'
                        el.style.height = `${Math.min(el.scrollHeight, 96)}px`
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        void sendMessageText(draft)
                      }
                    }}
                    placeholder={ru.coachAi.chat.placeholder}
                    aria-label={ru.coachAi.chat.placeholder}
                  />
                  <motion.button
                    type="submit"
                    disabled={draft.trim().length < 2 || sending}
                    whileTap={draft.trim().length < 2 || sending ? undefined : m.pressIcon.whileTap}
                    animate={
                      m.reduced
                        ? undefined
                        : { scale: draft.trim().length >= 2 && !sending ? 1 : 0.94 }
                    }
                    transition={m.spring}
                    aria-label={ru.coachAi.chat.send}
                    className="touch flex size-[var(--stride-touch)] shrink-0 items-center justify-center rounded-full bg-accent text-on-accent disabled:opacity-40"
                  >
                    <Icon icon={Send} size={18} />
                  </motion.button>
                </form>
              )
            ) : (
              <Card padding={2}>
                <p className="text-caption text-label-secondary">{ru.coachAi.chat.offlineNote}</p>
              </Card>
            )}
            {renderChipPills()}
          </div>
        </>
      )}
    </div>
  )
}

/** Чат-Диспетчер в полноэкранном режиме шторки (Sheet fullScreen). */
export function CoachChatSheet(props: CoachChatSheetProps) {
  return (
    <Sheet open={props.open} onClose={props.onClose} fullScreen label={ru.coachAi.chat.title}>
      <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">
        <CoachChatPanel active={props.open} variant="sheet" {...props} />
      </div>
    </Sheet>
  )
}
