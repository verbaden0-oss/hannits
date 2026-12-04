import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Brain, ChevronLeft, MessageCircle, RotateCcw } from 'lucide-react'
import { ru } from '../../content/ru'
import type { TherapySessionMode } from '../../db/types'
import { Icon, Sheet } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { ChatThoughtContext } from '../../design/navigation'
import type { CoachChatMessage, CoachThoughtPayload } from '../../db/coach'
import type {
  AiBridgeProposal,
  BridgeAction,
  ChatChipKind,
  ChatSnapshotV2,
  ClinicalContextV1,
  CoachBriefV1,
  CoachMemoryCategory,
} from '../../engine/coach'
import { assessCrisisTrajectory } from '../../engine/coach/crisis'
import type { BridgeViewItem } from '../../state/coach'
import { executeBridgeAction, type BridgeCreatedTarget } from '../../state/bridgeExecutor'
import { useCoachAiStore } from '../../state/coachAi'
import { MAX_COACH_MEMORY, useCoachMemoryStore, type StoredChatTurn } from '../../state/coachMemory'
import { useRecoveryStore } from '../../state/recovery'
import { useSyncStore } from '../../state/sync'
import { selectActiveSession, useTherapyStore } from '../../state/therapy'
import { useUiStore } from '../../state/ui'
import { CrisisCard } from '../recovery/CrisisCard'
import { ThoughtConsentSheet } from '../recovery/ThoughtConsentSheet'
import { CoachComposer } from './CoachComposer'
import { CoachFormulationPanel } from './CoachFormulationPanel'
import { CoachMemoryPanel } from './CoachMemoryPanel'
import { CoachMessageThread } from './CoachMessageThread'
import { type ProposalState } from './CoachProposalCard'
import { CoachSessionBar } from './CoachSessionBar'

const MAX_USER_TURNS = 80

export interface CoachChatPanelProps {
  active: boolean
  variant?: 'page' | 'sheet'
  memoryOpen?: boolean
  onToggleMemory?: () => void
  onClose?: () => void
  brief: CoachBriefV1 | null
  snapshot: ChatSnapshotV2
  clinicalContext?: ClinicalContextV1 | null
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
  clinicalContext?: ClinicalContextV1 | null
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

/** Интерактивная панель живого КПТ-психолога и Чат-Диспетчера (страница /chat и полноэкранная шторка). */
export function CoachChatPanel({
  active,
  variant = 'sheet',
  memoryOpen: controlledMemoryOpen,
  onToggleMemory,
  onClose,
  brief,
  snapshot,
  clinicalContext = null,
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
  const streamChatTurn = useCoachAiStore((s) => s.streamChatTurn)
  const hasThoughtConsent = useCoachAiStore((s) => s.hasThoughtConsent)
  const setThoughtConsent = useCoachAiStore((s) => s.setThoughtConsent)
  const toast = useUiStore((s) => s.toast)

  const memoryNotes = useCoachMemoryStore((s) => s.notes)
  const setLegacyTurns = useCoachMemoryStore((s) => s.setChatTurns)
  const clearLegacyChatHistory = useCoachMemoryStore((s) => s.clearChatHistory)
  const addNote = useCoachMemoryStore((s) => s.addNote)
  const applyMemoryUpdates = useCoachMemoryStore((s) => s.applyMemoryUpdates)
  const removeNote = useCoachMemoryStore((s) => s.removeNote)
  const clearMemory = useCoachMemoryStore((s) => s.clearMemory)

  const sessions = useTherapyStore((s) => s.sessions)
  const activeSessionId = useTherapyStore((s) => s.activeSessionId)
  const activeMode = useTherapyStore((s) => s.activeMode)
  const setMode = useTherapyStore((s) => s.setMode)
  const startNewSession = useTherapyStore((s) => s.startNewSession)
  const appendTurn = useTherapyStore((s) => s.appendTurn)
  const removeSavedNoteFromTurn = useTherapyStore((s) => s.removeSavedNoteFromTurn)
  const markProposalStatus = useTherapyStore((s) => s.markProposalStatus)

  const activeSession = useMemo(
    () => selectActiveSession(sessions, activeSessionId),
    [sessions, activeSessionId],
  )

  const turns = useMemo<StoredChatTurn[]>(() => {
    const rawTurns = activeSession?.turns ?? []
    const out: StoredChatTurn[] = []
    for (const t of rawTurns) {
      out.push({
        id: t.id,
        role: t.role,
        text: t.text,
        proposals: Array.isArray(t.proposals) ? (t.proposals as AiBridgeProposal[]) : undefined,
        widgets: Array.isArray(t.widgets) ? t.widgets : undefined,
        savedNotes: t.savedNotes,
      })
    }
    return out
  }, [activeSession])

  const persistedProposalStates = useMemo<Record<string, ProposalState>>(() => {
    const map: Record<string, ProposalState> = {}
    for (const t of activeSession?.turns ?? []) {
      if (!t.proposalStatuses) continue
      for (const [key, st] of Object.entries(t.proposalStatuses)) {
        map[key] = { status: st.status }
      }
    }
    return map
  }, [activeSession])

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const [crisisActive, setCrisisActive] = useState(false)
  const [localMemoryOpen, setLocalMemoryOpen] = useState(false)
  const [formulationOpen, setFormulationOpen] = useState(false)
  const [showThoughtConsent, setShowThoughtConsent] = useState(false)
  const [newMemoryDraft, setNewMemoryDraft] = useState('')
  const [manualCategory, setManualCategory] = useState<CoachMemoryCategory>('like')
  const [proposalStates, setProposalStates] = useState<Record<string, ProposalState>>({})

  const memoryOpen = controlledMemoryOpen ?? localMemoryOpen
  const toggleMemory = onToggleMemory ?? (() => setLocalMemoryOpen((v) => !v))

  const abortRef = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const lastSeedRef = useRef<string | null>(null)
  const seqRef = useRef(1)

  const userTurnCount = useMemo(() => {
    let count = 0
    for (const t of turns) {
      if (t.role === 'user') count += 1
    }
    return count
  }, [turns])

  const mergedProposalStates = useMemo<Record<string, ProposalState>>(
    () => ({ ...persistedProposalStates, ...proposalStates }),
    [persistedProposalStates, proposalStates],
  )

  useEffect(() => {
    if (!active) {
      abortRef.current?.abort()
      abortRef.current = null
      lastSeedRef.current = null
      setStreamingText('')
      return
    }
    if (variant === 'sheet') {
      setDraft('')
      setSending(false)
      setStreamingText('')
      setCrisisActive(false)
      setLocalMemoryOpen(false)
      setFormulationOpen(false)
      setNewMemoryDraft('')
    }
  }, [active, variant])

  useEffect(() => {
    if (active && !memoryOpen && !formulationOpen) {
      bottomRef.current?.scrollIntoView({ block: 'end' })
    }
  }, [active, memoryOpen, formulationOpen, turns.length, sending, streamingText.length])

  const handleStartNewSession = async (nextMode?: TherapySessionMode) => {
    haptic()
    await startNewSession(nextMode ?? activeMode)
    clearLegacyChatHistory()
    setProposalStates({})
    setStreamingText('')
    setFormulationOpen(false)
  }

  const sendMessageText = async (rawText: string) => {
    const clean = rawText.trim()
    if (clean.length < 2 || sending || userTurnCount >= MAX_USER_TURNS || !token || !canUseAi) return

    const attachThought: CoachThoughtPayload | null = thoughtContext
      ? {
          date: thoughtContext.date,
          situation: thoughtContext.situation,
          automaticThought: thoughtContext.automaticThought,
          emotions: thoughtContext.emotions,
          ...(thoughtContext.evidenceFor ? { evidenceFor: thoughtContext.evidenceFor } : {}),
          ...(thoughtContext.evidenceAgainst ? { evidenceAgainst: thoughtContext.evidenceAgainst } : {}),
          ...(thoughtContext.balancedThought ? { balancedThought: thoughtContext.balancedThought } : {}),
          ...(thoughtContext.distortions?.length ? { distortions: thoughtContext.distortions } : {}),
        }
      : null

    const recentUserTexts: string[] = []
    for (const t of turns) {
      if (t.role === 'user') recentUserTexts.push(t.text)
    }
    const crisisText = attachThought
      ? `${clean} ${attachThought.situation} ${attachThought.automaticThought} ${attachThought.emotions}`
      : clean
    const crisisCheck = assessCrisisTrajectory({
      currentText: crisisText,
      recentUserTexts,
      directPhrases: ru.coachAi.lexicon.crisis,
      urgentPhrases: ru.coachAi.lexicon.cssrsUrgent,
      hopelessnessPhrases: ru.coachAi.lexicon.cssrsHopelessness,
      acuteLossPhrases: ru.coachAi.lexicon.cssrsAcuteLoss,
    })
    if (crisisCheck.crisis) {
      setCrisisActive(true)
      return
    }

    const historySlice = turns.slice(-20)
    const historyPayload: CoachChatMessage[] = []
    for (const t of historySlice) {
      historyPayload.push({ role: t.role, text: t.text })
    }

    const userItem: StoredChatTurn = { id: `u-${Date.now()}-${seqRef.current++}`, role: 'user', text: clean }
    await appendTurn(userItem)
    setLegacyTurns((prev) => [...prev, userItem])
    setDraft('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    setSending(true)
    setStreamingText('')

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await streamChatTurn(
        {
          message: clean,
          history: historyPayload,
          brief,
          snapshot,
          clinicalContext: hasThoughtConsent ? clinicalContext : null,
          ...(attachThought ? { thoughtContext: attachThought } : {}),
        },
        token,
        (delta) => {
          setStreamingText((prev) => prev + delta)
        },
        controller.signal,
      )
      if (res?.crisis) {
        setCrisisActive(true)
        return
      }
      if (res?.reply) {
        let savedNotes: Array<{ id: string; text: string }> = []
        if (res.memoryUpdates && res.memoryUpdates.length > 0) {
          savedNotes = applyMemoryUpdates(res.memoryUpdates).map((u) => ({ id: u.id, text: u.text }))
        } else if (res.memoryNote) {
          const noteId = addNote(res.memoryNote.category, res.memoryNote.text, 'chat')
          if (noteId) savedNotes = [{ id: noteId, text: res.memoryNote.text }]
        }
        const turnIdx = seqRef.current++
        const proposals = (res.proposals ?? []).map((p, idx) => ({ ...p, id: `ai-${Date.now()}-${turnIdx}-${idx}` }))
        const widgets = Array.isArray(res.widgets) ? res.widgets : undefined
        const assistantItem: StoredChatTurn = {
          id: `a-${Date.now()}-${turnIdx}`,
          role: 'assistant',
          text: res.reply,
          proposals,
          widgets,
          savedNotes,
        }
        await appendTurn(assistantItem)
        setLegacyTurns((prev) => [...prev, assistantItem])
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
      setStreamingText('')
      abortRef.current = null
    }
  }

  useEffect(() => {
    if (!active || !initialPrompt || !canUseAi || lastSeedRef.current === initialPrompt) return
    lastSeedRef.current = initialPrompt
    void sendMessageText(initialPrompt)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, initialPrompt, canUseAi])

  const findTurnIdForProposal = (proposalKey: string): string | null => {
    for (const t of turns) {
      if (t.proposals?.some((p) => p.id === proposalKey)) return t.id
    }
    return null
  }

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
        const ownerTurnId = findTurnIdForProposal(key)
        if (ownerTurnId) {
          void markProposalStatus(ownerTurnId, key, 'done')
        }
        toast(res.label)
        return true
      }
      setProposalStates((prev) => ({ ...prev, [key]: { status: 'idle' } }))
      toast(res.label)
      return false
    } catch {
      setProposalStates((prev) => ({ ...prev, [key]: { status: 'idle' } }))
      toast(ru.common.saveError)
      return false
    }
  }

  const runWidgetAction = async (action: BridgeAction): Promise<boolean> => {
    const res = await executeBridgeAction(action, {
      onNavigate: (to) => {
        onClose?.()
        onNavigate(to)
      },
      onTelemetry: onRecordBridgeEvent,
    })
    toast(res.label)
    return res.ok
  }

  const runUndo = async (key: string) => {
    const current = mergedProposalStates[key]
    if (!current?.undo) return
    setProposalStates((prev) => ({ ...prev, [key]: { status: 'busy' } }))
    try {
      await current.undo()
      setProposalStates((prev) => ({ ...prev, [key]: { status: 'idle' } }))
      const ownerTurnId = findTurnIdForProposal(key)
      if (ownerTurnId) {
        void markProposalStatus(ownerTurnId, key, 'idle')
      }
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
      const st = mergedProposalStates[p.id]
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
      const reportTurn: StoredChatTurn = {
        id: `batch-report:${Date.now()}`,
        role: 'assistant',
        text: ru.coachAi.chat.batchDone(appliedCount),
      }
      await appendTurn(reportTurn)
      setLegacyTurns((prev) => [...prev, reportTurn])
    }
    if (navigations.length > 0) {
      await runProposal(navigations[0].id, navigations[0].action)
    }
  }

  const handleRemoveSavedNote = (turnId: string, noteId: string) => {
    removeNote(noteId)
    void removeSavedNoteFromTurn(turnId, noteId)
    setLegacyTurns((prev) =>
      prev.map((t) => (t.id === turnId ? { ...t, savedNotes: withoutSavedNote(t.savedNotes, noteId) } : t)),
    )
  }

  const handleAddManualMemory = () => {
    const clean = newMemoryDraft.trim()
    if (clean.length < 3) return
    const created = addNote(manualCategory, clean, 'user')
    if (created) setNewMemoryDraft('')
  }

  const limitReached = userTurnCount >= MAX_USER_TURNS

  const inspectTarget = (target: BridgeCreatedTarget) => {
    onClose?.()
    onNavigate(target.route)
  }

  const handleSelectMode = (mode: TherapySessionMode) => {
    setFormulationOpen(false)
    if (memoryOpen) toggleMemory()
    if ((mode === 'urge_surfing' || mode === 'lapse_chain') && recoveryPlan.enabled && !hasThoughtConsent) {
      setShowThoughtConsent(true)
    }
    void setMode(mode)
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
            {(memoryOpen || formulationOpen) && (
              <motion.button
                type="button"
                whileTap={m.pressIcon.whileTap}
                transition={m.spring}
                onClick={() => {
                  haptic()
                  if (memoryOpen) toggleMemory()
                  if (formulationOpen) setFormulationOpen(false)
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
              {memoryOpen
                ? ru.coachAi.chat.memoryTitle
                : formulationOpen
                  ? ru.coachAi.chat.therapy.formulationTitle
                  : ru.coachAi.chat.title}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!memoryOpen && !formulationOpen && turns.length > 0 && (
              <motion.button
                type="button"
                whileTap={m.pressIcon.whileTap}
                transition={m.spring}
                onClick={() => void handleStartNewSession()}
                aria-label={ru.coachAi.chat.therapy.newSession}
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
                setFormulationOpen(false)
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

      {!memoryOpen && (
        <CoachSessionBar
          activeMode={activeMode}
          formulationOpen={formulationOpen}
          hasThoughtConsent={hasThoughtConsent}
          recoveryEnabled={recoveryPlan.enabled}
          onSelectMode={handleSelectMode}
          onToggleFormulation={() => setFormulationOpen((v) => !v)}
          onRequestThoughtConsent={() => setShowThoughtConsent(true)}
        />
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
      ) : formulationOpen ? (
        <CoachFormulationPanel
          variant={variant}
          onClosePanel={() => setFormulationOpen(false)}
          onSelectMode={handleSelectMode}
        />
      ) : (
        <>
          {crisisActive && (
            <CrisisCard supportContact={recoveryPlan.supportContact} onClose={() => setCrisisActive(false)} />
          )}

          <CoachMessageThread
            variant={variant}
            activeMode={activeMode}
            thoughtContext={thoughtContext}
            inbox={inbox}
            snapshot={snapshot}
            existingBarriers={recoveryPlan.barriers}
            turns={turns}
            proposalStates={mergedProposalStates}
            sending={sending}
            streamingText={streamingText}
            bottomRef={bottomRef}
            onRunInboxItem={runInboxItem}
            onRunProposal={(key, action) => void runProposal(key, action)}
            onApplyWidgetAction={runWidgetAction}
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
            onStartNewSession={() => void handleStartNewSession()}
          />
        </>
      )}

      <ThoughtConsentSheet
        open={showThoughtConsent}
        onClose={() => setShowThoughtConsent(false)}
        onAccept={() => {
          setThoughtConsent(true)
          setShowThoughtConsent(false)
        }}
        onManual={() => setShowThoughtConsent(false)}
      />
    </div>
  )
}

/** Чат с живым КПТ-психологом в полноэкранном режиме шторки (Sheet fullScreen). */
export function CoachChatSheet(props: CoachChatSheetProps) {
  return (
    <Sheet open={props.open} onClose={props.onClose} fullScreen label={ru.coachAi.chat.title}>
      <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">
        <CoachChatPanel active={props.open} variant="sheet" {...props} />
      </div>
    </Sheet>
  )
}
