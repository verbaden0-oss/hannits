import { motion } from 'framer-motion'
import {
  BookOpen,
  Brain,
  Compass,
  GitBranch,
  HeartHandshake,
  ListChecks,
  NotebookPen,
  RotateCcw,
  ScanEye,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  Waves,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { RefObject } from 'react'
import type { ChatChipKind } from '../../engine/coach'
import { Button, Card, Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { ru } from '../../content/ru'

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
  cbtTherapyPlan: ShieldCheck,
  antiCasinoDrill: ScanEye,
  trainDistortions: Brain,
  surfUrgeNow: Waves,
  unpackTrigger: Compass,
  challengeBelief: Brain,
  reviewLapseChain: GitBranch,
}

export interface CoachComposerProps {
  canUseAi: boolean
  limitReached: boolean
  sending: boolean
  draft: string
  chips: ChatChipKind[]
  textareaRef: RefObject<HTMLTextAreaElement | null>
  onDraftChange: (value: string) => void
  onSend: (text: string) => void
  onStartNewSession?: () => void
}

export function CoachComposer({
  canUseAi,
  limitReached,
  sending,
  draft,
  chips,
  textareaRef,
  onDraftChange,
  onSend,
  onStartNewSession,
}: CoachComposerProps) {
  const m = useMotion()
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
                onSend(ru.coachAi.chat.chips[kind].prompt)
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

  return (
    <div className="mt-auto flex shrink-0 flex-col gap-1 border-t border-separator/40 pt-1.5">
      {canUseAi ? (
        limitReached ? (
          <Card padding={2} className="flex flex-col gap-1">
            <p className="text-caption text-label-secondary">{ru.coachAi.chat.therapy.sessionLimitReached}</p>
            {onStartNewSession && (
              <Button variant="secondary" onClick={onStartNewSession}>
                <Icon icon={RotateCcw} size={15} />
                <span>{ru.coachAi.chat.therapy.startNewSessionCta}</span>
              </Button>
            )}
          </Card>
        ) : (
          <form
            className="surface flex items-center gap-1 rounded-card p-1"
            onSubmit={(e) => {
              e.preventDefault()
              onSend(draft)
            }}
          >
            <textarea
              ref={textareaRef}
              style={{ fontSize: '16px', touchAction: 'manipulation' }}
              className="min-h-[var(--stride-touch)] max-h-36 flex-1 resize-none bg-transparent px-1 py-1.5 text-base leading-snug outline-none"
              rows={1}
              maxLength={3000}
              value={draft}
              onChange={(e) => {
                const val = e.target.value
                onDraftChange(val)
                const el = e.target
                if (el.scrollHeight > el.clientHeight || val.includes('\n') || val.length === 0) {
                  el.style.height = 'auto'
                  el.style.height = `${Math.min(el.scrollHeight, 144)}px`
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  onSend(draft)
                }
              }}
              placeholder={ru.coachAi.chat.placeholder}
              aria-label={ru.coachAi.chat.placeholder}
            />
            <motion.button
              type="submit"
              disabled={draft.trim().length < 2 || sending}
              whileTap={draft.trim().length < 2 || sending ? undefined : m.pressIcon.whileTap}
              animate={m.reduced ? undefined : { scale: draft.trim().length >= 2 && !sending ? 1 : 0.94 }}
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
  )
}
