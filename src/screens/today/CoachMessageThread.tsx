import { AnimatePresence, motion } from 'framer-motion'
import { Pin } from 'lucide-react'
import type { RefObject } from 'react'
import { formatDate, ru } from '../../content/ru'
import { Icon, Sources } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { ChatThoughtContext } from '../../design/navigation'
import type { BridgeAction, ChatSnapshotV2, ChatWidgetSpec } from '../../engine/coach'
import type { BridgeCreatedTarget } from '../../state/bridgeExecutor'
import type { BridgeViewItem } from '../../state/coach'
import type { StoredChatTurn } from '../../state/coachMemory'
import { CoachInlineWidget } from './CoachInlineWidget'
import { ActionProposalCard, countPending, type ProposalState } from './CoachProposalCard'

export interface CoachMessageThreadProps {
  variant: 'page' | 'sheet'

  thoughtContext: ChatThoughtContext | null
  inbox: BridgeViewItem[]
  snapshot: ChatSnapshotV2
  existingBarriers?: readonly string[]
  turns: StoredChatTurn[]
  proposalStates: Record<string, ProposalState>
  sending: boolean
  streamingText?: string
  bottomRef: RefObject<HTMLDivElement | null>
  onRunInboxItem: (item: BridgeViewItem) => void
  onRunProposal: (key: string, action: BridgeAction) => void
  onApplyWidgetAction: (action: BridgeAction) => Promise<boolean>
  onUndo: (key: string) => void
  onRunAll: (turn: StoredChatTurn) => void
  onRemoveSavedNote: (turnId: string, noteId: string) => void
  onInspectTarget: (target: BridgeCreatedTarget) => void
  /** Переход к записи-источнику внутри Stride. */
  onFollowSource?: () => void
}

export function CoachMessageThread({
  variant,

  thoughtContext,
  inbox,
  snapshot,
  existingBarriers = [],
  turns,
  proposalStates,
  sending,
  streamingText = '',
  bottomRef,
  onRunInboxItem,
  onRunProposal,
  onApplyWidgetAction,
  onUndo,
  onRunAll,
  onRemoveSavedNote,
  onInspectTarget,
  onFollowSource,
}: CoachMessageThreadProps) {
  const m = useMotion()
  return (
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
          {thoughtContext.balancedThought && (
            <p className="text-caption text-accent">{thoughtContext.balancedThought}</p>
          )}
        </div>
      )}

      <div className="flex max-w-[94%] flex-col gap-1 self-start">
        {turns.length === 0 && (
          <div className="surface rounded-card px-2 py-1.5 text-sm leading-snug text-label">
            <p className="whitespace-pre-line">{ru.coachAi.chat.emptyGreeting}</p>
          </div>
        )}
        {inbox.length > 0 ? (
          <div className="surface flex flex-col gap-1 rounded-card p-1.5">
            <p className="px-0.5 text-caption font-semibold text-label-secondary">
              {ru.coachAi.chat.inboxIntro(inbox.length)}
            </p>
            {inbox.map((item) => {
              const key = `inbox:${item.id}`
              const state = proposalStates[key] ?? { status: 'idle' as const }
              return (
                <ActionProposalCard
                  key={item.id}
                  domain={item.domain}
                  action={item.action}
                  snapshot={snapshot}
                  title={item.title}
                  ctaLabel={item.ctaLabel}
                  state={state}
                  onApply={() => onRunInboxItem(item)}
                  onUndo={() => onUndo(key)}
                  onInspect={state.target ? () => onInspectTarget(state.target!) : undefined}
                />
              )
            })}
          </div>
        ) : turns.length > 0 ? (
          <div className="surface rounded-card px-2 py-1.5 text-sm leading-snug text-label">
            <p className="whitespace-pre-line">{ru.coachAi.chat.greeting}</p>
          </div>
        ) : null}
      </div>

      <AnimatePresence initial={false}>
        {turns.map((turn) => {
          const pendingCount = countPending(turn.proposals, proposalStates)
          const widgets = Array.isArray(turn.widgets) ? (turn.widgets as ChatWidgetSpec[]) : []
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
                <p className="whitespace-pre-line">{turn.text}</p>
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
                <p className="whitespace-pre-line">{turn.text}</p>
                <Sources sources={turn.sources} onFollow={onFollowSource} />
                {widgets.length > 0 && (
                  <div className="flex flex-col gap-1 pt-0.5">
                    {widgets.map((widget, wIdx) => (
                      <CoachInlineWidget
                        key={`${turn.id}:w:${wIdx}`}
                        widget={widget}
                        existingBarriers={existingBarriers}
                        onApplyAction={onApplyWidgetAction}
                      />
                    ))}
                  </div>
                )}
                {turn.proposals && turn.proposals.length > 0 && (
                  <div className="flex flex-col gap-1 pt-0.5">
                    {turn.proposals.map((proposal) => {
                      const state = proposalStates[proposal.id] ?? { status: 'idle' as const }
                      return (
                        <ActionProposalCard
                          key={proposal.id}
                          domain={proposal.domain}
                          action={proposal.action}
                          snapshot={snapshot}
                          title={proposal.title}
                          ctaLabel={proposal.ctaLabel}
                          state={state}
                          onApply={() => onRunProposal(proposal.id, proposal.action)}
                          onUndo={() => onUndo(proposal.id)}
                          onInspect={state.target ? () => onInspectTarget(state.target!) : undefined}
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
                          onRunAll(turn)
                        }}
                        className="touch self-start px-1 text-caption font-semibold text-accent"
                      >
                        {ru.coachAi.chat.applyAll(pendingCount)}
                      </motion.button>
                    )}
                  </div>
                )}
                {turn.savedNotes &&
                  turn.savedNotes.map((savedNote) => (
                    <div
                      key={savedNote.id}
                      className="row-separator flex items-center justify-between gap-1 pt-1 text-caption text-label-secondary"
                    >
                      <span className="flex min-w-0 items-center gap-0.5">
                        <Icon icon={Pin} size={13} className="shrink-0 text-accent" />
                        <span className="truncate">{ru.coachAi.chat.remembered(savedNote.text)}</span>
                      </span>
                      <motion.button
                        type="button"
                        whileTap={m.press.whileTap}
                        transition={m.spring}
                        onClick={() => {
                          haptic()
                          onRemoveSavedNote(turn.id, savedNote.id)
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
        streamingText ? (
          <motion.div
            variants={m.bubbleAssistant}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex max-w-[94%] flex-col gap-1 self-start"
          >
            <div className="surface flex flex-col gap-1 rounded-card px-2 py-1.5 text-sm leading-snug text-label">
              <p className="whitespace-pre-line">{streamingText}</p>
              <span className="text-tab-label text-label-secondary">{ru.coachAi.chat.therapy.streamingStatus}</span>
            </div>
          </motion.div>
        ) : (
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
        )
      )}
      <div ref={bottomRef} />
    </div>
  )
}
