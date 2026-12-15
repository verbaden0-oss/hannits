import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, MessageCircleQuestionMark, MessageSquarePlus, X } from 'lucide-react'
import { ru } from '../../content/ru'
import type { TherapySessionMode } from '../../db/types'
import { Button, Icon, IconButton, Segmented, Sheet } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useSwipeBack, type ChatOpenLoop, type ChatThoughtContext } from '../../design/navigation'
import type { CoachChatMessage, CoachThoughtPayload } from '../../db/coach'
import type {
  AiBridgeProposal,
  BridgeAction,
  ChatSnapshotV2,
  ClinicalContextV1,
  CoachBriefV1,
  CoachMemoryCategory,
} from '../../engine/coach'
import { assessCrisisTrajectory } from '../../engine/coach/crisis'
import { selectPreviousSession } from '../../engine/coach/previousSession'
import { today } from '../../engine/dates'
import { sendChatMessage, useChatRunStore, watchChatRun } from '../../state/chatRun'
import { useDraftStore } from '../../state/drafts'
import type { BridgeViewItem } from '../../state/coach'
import { useCoachAgentStore } from '../../state/coachAgent'
import { executeBridgeAction, type BridgeCreatedTarget } from '../../state/bridgeExecutor'
import { useCoachAiStore } from '../../state/coachAi'
import { useCoachMemoryStore, type StoredChatTurn } from '../../state/coachMemory'
import { useRecoveryStore } from '../../state/recovery'
import { useSyncStore } from '../../state/sync'
import { selectActiveSession, useTherapyStore } from '../../state/therapy'
import { useUiStore } from '../../state/ui'
import { CrisisCard } from '../recovery/CrisisCard'
import { CoachComposer } from './CoachComposer'
import { CoachFormulationPanel } from './CoachFormulationPanel'
import { CoachMemoryPanel } from './CoachMemoryPanel'
import { CoachMessageThread } from './CoachMessageThread'
import { CoachTimeline } from './CoachTimeline'
import { CoachWelcome } from './CoachWelcome'
import { type ProposalState } from './CoachProposalCard'

const MAX_USER_TURNS = 80

const KNOW_TABS = [
  { value: 'memory', label: ru.coachAi.chat.knowTabs.memory },
  { value: 'formulation', label: ru.coachAi.chat.knowTabs.formulation },
] as const

export interface CoachChatPanelProps {
  active: boolean
  variant?: 'page' | 'sheet'
  /** Сразу открыть карту КПТ (ссылка на источник ответа). */
  initialFormulationOpen?: boolean
  onBack?: () => void
  onClose?: () => void
  brief: CoachBriefV1 | null
  snapshot: ChatSnapshotV2
  clinicalContext?: ClinicalContextV1 | null
  inbox: BridgeViewItem[]
  canUseAi: boolean
  initialPrompt?: string | null
  thoughtContext?: ChatThoughtContext | null
  openLoop?: ChatOpenLoop | null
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
  canUseAi: boolean
  initialPrompt?: string | null
  thoughtContext?: ChatThoughtContext | null
  openLoop?: ChatOpenLoop | null
  onNavigate: (to: string) => void
  onRecordBridgeEvent: (event: 'bridge_applied' | 'bridge_undone' | 'bridge_dismissed', actionKind: string) => void
}

/** Интерактивная панель живого КПТ-психолога и Чат-Диспетчера (страница /chat и полноэкранная шторка). */
export function CoachChatPanel({
  active,
  variant = 'sheet',
  initialFormulationOpen = false,
  onBack,
  onClose,
  brief,
  snapshot,
  clinicalContext = null,
  inbox,
  canUseAi,
  initialPrompt = null,
  thoughtContext = null,
  openLoop = null,
  onNavigate,
  onRecordBridgeEvent,
}: CoachChatPanelProps) {
  const token = useSyncStore((s) => s.session?.token ?? null)
  const recoveryPlan = useRecoveryStore((s) => s.plan)
  const hasNotesConsent = useCoachAiStore((s) => Boolean(s.settings?.notesAvailable && s.settings.notesConsentAt))
  const answerLoop = useCoachAgentStore((s) => s.answerLoop)
  const toast = useUiStore((s) => s.toast)

  const memoryNotes = useCoachMemoryStore((s) => s.notes)

  const clearLegacyChatHistory = useCoachMemoryStore((s) => s.clearChatHistory)
  const addNote = useCoachMemoryStore((s) => s.addNote)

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

  const run = useChatRunStore()
  const sending = run.sending && (run.sessionId === null || run.sessionId === activeSessionId)
  const streamingText = sending ? run.text : ''

  const lastTime = useMemo(() => selectPreviousSession(sessions, activeSessionId, today()), [sessions, activeSessionId])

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
        sources: t.sources,
        basicChat: t.basicChat,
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

  const draft = useDraftStore((s) => s.coachDraft)
  const setDraft = useDraftStore((s) => s.setCoachDraft)
  const clearDraftIfMatches = useDraftStore((s) => s.clearCoachDraftIfMatches)

  const [crisisActive, setCrisisActive] = useState(false)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [formulationOpen, setFormulationOpen] = useState(initialFormulationOpen)
  useEffect(() => {
    if (initialFormulationOpen) setFormulationOpen(true)
  }, [initialFormulationOpen])
  const [loopAnswered, setLoopAnswered] = useState(false)
  const [newMemoryDraft, setNewMemoryDraft] = useState('')
  const [manualCategory, setManualCategory] = useState<CoachMemoryCategory>('like')
  const [proposalStates, setProposalStates] = useState<Record<string, ProposalState>>({})

  const showingKnowledge = memoryOpen || formulationOpen
  const backToChat = () => {
    setMemoryOpen(false)
    setFormulationOpen(false)
  }
  useSwipeBack(variant === 'page' && showingKnowledge ? backToChat : undefined)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const lastSeedRef = useRef<string | null>(null)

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

  // Пока чат открыт, ответ видно здесь; закрытый чат ответ не прерывает.
  useEffect(() => (active ? watchChatRun() : undefined), [active])

  useEffect(() => {
    if (active) setLoopAnswered(false)
  }, [active, openLoop?.id])

  const loop = openLoop && !loopAnswered ? openLoop : null

  useEffect(() => {
    if (!active) {
      lastSeedRef.current = null
      return
    }
    if (variant === 'sheet') {
      setCrisisActive(false)
      setMemoryOpen(false)
      setFormulationOpen(false)
      setNewMemoryDraft('')
    }
  }, [active, variant])

  useEffect(() => {
    if (!active || !run.crisis) return
    setCrisisActive(true)
    run.clearCrisis()
  }, [active, run.crisis, run.clearCrisis])

  const handleStartNewSession = async (nextMode?: TherapySessionMode) => {
    haptic()
    await startNewSession(nextMode ?? activeMode)
    clearLegacyChatHistory()
    setProposalStates({})
    setFormulationOpen(false)
  }

  const sendMessageText = async (rawText: string) => {
    const clean = rawText.trim()
    if (clean.length < 2 || run.sending || userTurnCount >= MAX_USER_TURNS || !token || !canUseAi) return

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

    if (loop) {
      setLoopAnswered(true)
      void answerLoop(loop.id, token)
    }
    const previousSession =
      turns.length === 0 ? selectPreviousSession(sessions, activeSessionId, today(), { wireSafe: true }) : null

    await sendChatMessage({
      text: clean,
      token,
      // Подсказка приложения может пересказывать личные записи — это уже не «просто разговор».
      basicChat: !hasNotesConsent && !attachThought && rawText !== initialPrompt,
      params: {
        history: historyPayload,
        brief,
        snapshot,
        clinicalContext,
        ...(previousSession ? { previousSession } : {}),
        ...(loop && (!loop.private || hasNotesConsent)
          ? { openLoop: { question: loop.question, daysAgo: loop.daysAgo } }
          : {}),
        ...(attachThought ? { thoughtContext: attachThought } : {}),
      },
      onStored: () => {
        clearDraftIfMatches(rawText)
      },
    })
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
    }
    if (navigations.length > 0) {
      await runProposal(navigations[0].id, navigations[0].action)
    }
  }

  const handleRemoveSavedNote = (turnId: string, noteId: string) => {
    removeNote(noteId)
    void removeSavedNoteFromTurn(turnId, noteId)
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
    backToChat()
    void setMode(mode)
  }

  const showWelcome = !turns.length && !sending && !thoughtContext && !loop && !crisisActive
  const previous = lastTime && !turns.length ? ru.coachAi.chat.lastTime(lastTime.daysAgo, lastTime.text) : undefined
  const closeSheet = variant === 'sheet' && !showingKnowledge
  const Heading = variant === 'sheet' ? 'h2' : 'h1'

  return (
    <div className="mentor-panel mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col pb-1.5">
      <header className="flex shrink-0 items-center gap-1 px-1 py-1">
        <IconButton
          icon={closeSheet ? X : ChevronLeft}
          label={closeSheet ? ru.common.close : ru.common.back}
          onClick={showingKnowledge ? backToChat : closeSheet ? onClose : onBack}
        />
        <div className="min-w-0 flex-1 text-center">
          <Heading className="text-balance text-title font-bold">
            {showingKnowledge ? ru.coachAi.chat.knowTitle : ru.coachAi.chat.title}
          </Heading>
          {!showingKnowledge && canUseAi && (
            <p className="text-caption text-label-secondary">{ru.coachAi.chat.subtitle}</p>
          )}
        </div>
        {!showingKnowledge && turns.length > 0 && !limitReached && !crisisActive ? (
          <IconButton
            icon={MessageSquarePlus}
            disabled={run.sending}
            label={ru.coachAi.chat.therapy.newSession}
            onClick={() => void handleStartNewSession()}
          />
        ) : (
          <span className="w-[var(--stride-touch)] shrink-0" />
        )}
      </header>

      {showingKnowledge && (
        <div className="shrink-0 px-2 pb-1">
          <Segmented
            options={KNOW_TABS}
            value={memoryOpen ? 'memory' : 'formulation'}
            onChange={(tab) => {
              setFormulationOpen(tab === 'formulation')
              setMemoryOpen(tab === 'memory')
            }}
            label={ru.coachAi.chat.knowTitle}
          />
        </div>
      )}

      {showingKnowledge ? (
        <div className="flex min-h-0 flex-1 flex-col px-2">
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
        <CoachFormulationPanel
          onClosePanel={() => setFormulationOpen(false)}
          onSelectMode={handleSelectMode}
        />
        )}
        </div>
      ) : crisisActive ? (
        <div role="alert" className="min-h-0 flex-1 overflow-y-auto px-2 py-1">
          <CrisisCard supportContact={recoveryPlan.supportContact} onClose={() => setCrisisActive(false)} />
        </div>
      ) : (
        <>
          <CoachTimeline hasMessages={turns.length > 0 || sending} sessionId={activeSessionId} sending={sending}>
          {showWelcome ? (
            <CoachWelcome
              canUseAi={canUseAi}
              previous={previous}
              draft={draft}
              onChoose={(prompt) => {
                setDraft(prompt)
                textareaRef.current?.focus({ preventScroll: true })
              }}
            />
          ) : previous && <p className="text-caption text-label-secondary">{previous}</p>}
          <CoachMessageThread
            thoughtContext={thoughtContext}
            inbox={inbox}
            snapshot={snapshot}
            existingBarriers={recoveryPlan.barriers}
            turns={turns}
            proposalStates={mergedProposalStates}
            sending={sending}
            streamingText={streamingText}
            onRunInboxItem={runInboxItem}
            onRunProposal={(key, action) => void runProposal(key, action)}
            onApplyWidgetAction={runWidgetAction}
            onUndo={(key) => void runUndo(key)}
            onRunAll={(turn) => void runAllInTurn(turn)}
            onRemoveSavedNote={handleRemoveSavedNote}
            onInspectTarget={inspectTarget}
            onFollowSource={onClose}
          />

          {loop && (
            <div className="surface flex flex-col gap-1.5 rounded-card border border-accent/20 p-1.5">
              <div className="flex items-start gap-1.5">
                <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                  <Icon icon={MessageCircleQuestionMark} size={18} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-caption font-semibold uppercase text-label-secondary">
                    {ru.coachAi.agent.loopBannerTitle}
                  </span>
                  <p className="text-sm leading-snug text-label">{loop.question}</p>
                </div>
              </div>
              {canUseAi && !sending && (
                <div className="flex flex-wrap gap-1">
                  {ru.coachAi.agent.loopReplies.map((reply) => (
                    <Button key={reply} size="small" variant="secondary" onClick={() => void sendMessageText(reply)}>
                      {reply}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}

          {!canUseAi && (
            <div className="mx-auto flex max-w-md flex-col gap-1.5 pb-1 text-center">
              <p className="text-caption text-label-secondary">
                {token ? ru.coachAi.chat.offlineNote : ru.coachAi.chat.signInHint}
              </p>
              <Button onClick={() => {
                onClose?.()
                onNavigate(token ? '/profile?settings=coach' : '/profile?settings=account')
              }}>
                {token ? ru.coachAi.chat.settings : ru.coachAi.chat.signIn}
              </Button>
            </div>
          )}
          </CoachTimeline>
          {canUseAi && (
            <div className="shrink-0 px-2 pt-1">
              <CoachComposer
                limitReached={limitReached}
                sending={run.sending}
                draft={draft}
                textareaRef={textareaRef}
                onDraftChange={setDraft}
                onSend={(text) => void sendMessageText(text)}
                onStartNewSession={() => void handleStartNewSession()}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** Чат с живым КПТ-психологом в полноэкранном режиме шторки (Sheet fullScreen). */
export function CoachChatSheet(props: CoachChatSheetProps) {
  return (
    <Sheet open={props.open} onClose={props.onClose} fullScreen ownHeader label={ru.coachAi.chat.title}>
      <CoachChatPanel active={props.open} variant="sheet" {...props} />
    </Sheet>
  )
}
