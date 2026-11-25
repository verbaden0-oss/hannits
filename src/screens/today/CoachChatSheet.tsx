import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Brain, ChevronLeft, MessageCircle, RotateCcw } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon, Sheet } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { ChatThoughtContext } from '../../design/navigation'
import type { CoachChatMessage, CoachThoughtPayload } from '../../db/coach'
import type {
  BridgeAction,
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
import { CrisisCard } from '../recovery/CrisisCard'
import { CoachComposer } from './CoachComposer'
import { CoachMemoryPanel } from './CoachMemoryPanel'
import { CoachMessageThread } from './CoachMessageThread'
import { type ProposalState } from './CoachProposalCard'

const MAX_USER_TURNS = 24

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

  const runProposal = async (key: string, action: BridgeAction, bridgeId?: string): Promise<boolean> => {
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
        return true
      } else {
        setProposalStates((prev) => ({ ...prev, [key]: { status: 'idle' } }))
        toast(res.label)
        return false
      }
    } catch {
      setProposalStates((prev) => ({ ...prev, [key]: { status: 'idle' } }))
      toast(ru.common.saveError)
      return false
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
    const mutations: typeof turn.proposals = []
    const navigations: typeof turn.proposals = []
    for (const p of turn.proposals) {
      const st = proposalStates[p.id]
      if (st && st.status !== 'idle') continue
      if (p.action.kind === 'navigate') navigations.push(p)
      else mutations.push(p)
    }

    let appliedCount = 0
    for (const p of mutations) {
      const ok = await runProposal(p.id, p.action)
      if (ok) appliedCount += 1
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
    if (navigations.length > 0) {
      await runProposal(navigations[0].id, navigations[0].action)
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
        <CoachMemoryPanel
          variant={variant}
          memoryNotes={memoryNotes}
          newMemoryDraft={newMemoryDraft}
          manualCategory={manualCategory}
          onDraftChange={setNewMemoryDraft}
          onCategoryChange={setManualCategory}
          onAdd={handleAddManualMemory}
          onRemove={removeNote}
          onClear={clearMemory}
        />
      ) : (
        <>
          {crisisActive && (
            <CrisisCard supportContact={recoveryPlan.supportContact} onClose={() => setCrisisActive(false)} />
          )}

          <CoachMessageThread
            variant={variant}
            thoughtContext={thoughtContext}
            inbox={inbox}
            snapshot={snapshot}
            turns={turns}
            proposalStates={proposalStates}
            sending={sending}
            bottomRef={bottomRef}
            onRunInboxItem={runInboxItem}
            onRunProposal={(key, action) => void runProposal(key, action)}
            onUndo={(key) => void runUndo(key)}
            onRunAll={(turn) => void runAllInTurn(turn)}
            onRemoveSavedNote={handleRemoveSavedNote}
            onInspectTarget={inspectTarget}
          />

          <CoachComposer
            canUseAi={canUseAi}
            limitReached={limitReached}
            sending={sending}
            draft={draft}
            chips={chips}
            textareaRef={textareaRef}
            onDraftChange={setDraft}
            onSend={(text) => void sendMessageText(text)}
          />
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
