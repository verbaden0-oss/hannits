import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronRight,
  Compass,
  HeartHandshake,
  MessageCircleQuestionMark,
  RotateCcw,
  Sparkles,
  Sun,
  WandSparkles,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { AgentDesk, AgentInstrument, AgentLoop, AgentSurfaceKind, AgentWeeklyBrief } from '../../engine/coach/agentDesk'

const t = ru.coachAi.agent

const SURFACE: Record<AgentSurfaceKind, { icon: LucideIcon; tone: string; badge: string }> = {
  loop: { icon: MessageCircleQuestionMark, tone: 'bg-accent/15 text-accent', badge: t.loopBadge },
  focus: { icon: Sparkles, tone: 'bg-accent/15 text-accent', badge: t.focusBadge },
  gentle_support: { icon: HeartHandshake, tone: 'bg-ring-red/15 text-ring-red-label', badge: t.gentleBadge },
  silence_welcome: { icon: Sun, tone: 'bg-ring-green/15 text-ring-green-label', badge: t.silenceBadge },
  instrument: { icon: WandSparkles, tone: 'bg-accent/15 text-accent', badge: t.instrumentBadge },
  quiet: { icon: Sparkles, tone: 'bg-accent/15 text-accent', badge: t.focusBadge },
}

function DismissButton({ label, size, onPress }: { label: string; size: number; onPress: () => void }) {
  const m = useMotion()
  return (
    <motion.button
      type="button"
      whileTap={m.pressIcon.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        onPress()
      }}
      aria-label={label}
      className="touch flex shrink-0 items-center justify-center text-label-secondary"
    >
      <Icon icon={X} size={size} />
    </motion.button>
  )
}

function WeeklyBrief({
  brief,
  onDismiss,
  onDiscuss,
}: {
  brief: AgentWeeklyBrief
  onDismiss: (weekKey: string) => void
  onDiscuss: (question: string) => void
}) {
  return (
    <div className="flex flex-col gap-1 rounded-card bg-fill/60 p-1.5">
      <div className="flex items-start justify-between gap-1">
        <div className="flex items-center gap-1 text-accent">
          <Icon icon={Compass} size={14} className="shrink-0" />
          <span className="text-caption font-semibold uppercase">{t.weeklyBadge}</span>
        </div>
        <DismissButton label={t.weeklyDismissAria} size={14} onPress={() => onDismiss(brief.weekKey)} />
      </div>
      <p className="text-sm font-semibold leading-snug text-label">{brief.headline}</p>
      <p className="text-caption leading-snug text-label-secondary">{brief.synthesis}</p>
      <p className="text-caption leading-snug text-label">
        <span className="font-semibold text-accent">{`${t.weeklyLeverLabel}: `}</span>
        {brief.mainLever}
      </p>
      <div className="flex justify-end pt-0.5">
        <Button onClick={() => onDiscuss(brief.strategicQuestion)}>
          <span>{t.weeklyDiscussCta}</span>
          <Icon icon={ChevronRight} size={16} />
        </Button>
      </div>
    </div>
  )
}

export interface AgentDeskCardProps {
  desk: AgentDesk
  onOpenLoop: (loop: AgentLoop) => void
  onDismissLoop: (loopId: string) => void
  onAskChat: (prompt: string | null) => void
  onApplyInstrument: (instrument: AgentInstrument) => void
  onDismissInstrument: (actionId: string) => void
  onUndoAutoAction: (actionId: string) => void
  onDismissWeeklyBrief: (weekKey: string) => void
  onDiscussWeeklyBrief: (question: string) => void
}

/** «Стол» Наставника: открытый вопрос, фокус дня, инструмент момента или обзор недели. */
export function AgentDeskCard({
  desk,
  onOpenLoop,
  onDismissLoop,
  onAskChat,
  onApplyInstrument,
  onDismissInstrument,
  onUndoAutoAction,
  onDismissWeeklyBrief,
  onDiscussWeeklyBrief,
}: AgentDeskCardProps) {
  const m = useMotion()
  const { loop, weeklyBrief, autoNotice } = desk
  const surface = SURFACE[desk.surfaceKind]
  const primary = desk.primaryActionId ? (desk.instruments.find((i) => i.id === desk.primaryActionId) ?? null) : null
  const firstInstrument = desk.instruments[0]
  // Обзор недели сам по себе: не повторять его же текст сверху.
  const onlyWeekly =
    !loop && weeklyBrief !== null && desk.headline === weeklyBrief.headline && desk.body === weeklyBrief.synthesis
  const showPrimary = loop !== null || (desk.body.length > 0 && !weeklyBrief)

  const runPrimary = () => {
    haptic()
    if (loop) onOpenLoop(loop)
    else if (primary) onApplyInstrument(primary)
    else onAskChat(desk.chatPrompt)
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={`${desk.mode}:${loop?.id ?? desk.headline ?? desk.body}`}
        variants={m.fade}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={m.spring}
        className="surface flex flex-col gap-1.5 rounded-card border border-accent/20 p-1.5"
      >
        {!onlyWeekly && (
          <div className="flex items-start justify-between gap-1.5">
            <div className="flex min-w-0 flex-1 items-start gap-1.5">
              <span
                className={['flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full', surface.tone].join(' ')}
              >
                <Icon icon={surface.icon} size={20} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-caption font-semibold uppercase text-label-secondary">{surface.badge}</span>
                  {loop && (
                    <span className="rounded-full bg-accent/12 px-1.5 py-0.5 text-caption font-medium text-accent">
                      {t.daysAgo(loop.daysAgo)}
                    </span>
                  )}
                </div>
                {desk.headline && <p className="text-body font-semibold text-label">{desk.headline}</p>}
                {desk.body && <p className="text-sm leading-snug text-label">{desk.body}</p>}
              </div>
            </div>
            {loop ? (
              <DismissButton label={t.dismissAria} size={16} onPress={() => onDismissLoop(loop.id)} />
            ) : firstInstrument && desk.mode === 'instruments' ? (
              <DismissButton label={t.dismissAria} size={16} onPress={() => onDismissInstrument(firstInstrument.id)} />
            ) : null}
          </div>
        )}

        {autoNotice && (
          <div className="flex items-center justify-between gap-1.5 rounded-card bg-fill/75 px-2 py-1">
            <div className="flex min-w-0 items-center gap-1">
              <Icon icon={WandSparkles} size={14} className="shrink-0 text-accent" />
              <span className="truncate text-caption text-label-secondary">{`${t.autoAppliedBadge}: ${autoNotice.label}`}</span>
            </div>
            <motion.button
              type="button"
              whileTap={m.press.whileTap}
              transition={m.spring}
              onClick={() => {
                haptic()
                onUndoAutoAction(autoNotice.id)
              }}
              className="touch flex shrink-0 items-center gap-0.5 text-caption font-semibold text-accent"
            >
              <Icon icon={RotateCcw} size={13} />
              <span>{t.undoLabel}</span>
            </motion.button>
          </div>
        )}

        {(showPrimary || desk.instruments.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex flex-wrap items-center gap-1">
              {desk.instruments.map((instrument) =>
                showPrimary && instrument.id === primary?.id ? null : (
                  <motion.button
                    key={instrument.id}
                    type="button"
                    whileTap={m.press.whileTap}
                    transition={m.spring}
                    onClick={() => {
                      haptic()
                      onApplyInstrument(instrument)
                    }}
                    className="touch flex items-center gap-1 rounded-full bg-accent/12 px-2 text-caption font-semibold text-accent"
                  >
                    <Icon icon={WandSparkles} size={14} className="shrink-0" />
                    <span>{instrument.ctaLabel}</span>
                  </motion.button>
                ),
              )}
            </div>
            {showPrimary && (
              <Button onClick={runPrimary}>
                <span>{loop ? t.askAction : (desk.ctaLabel ?? t.discussAction)}</span>
                <Icon icon={ChevronRight} size={16} />
              </Button>
            )}
          </div>
        )}

        {weeklyBrief && <WeeklyBrief brief={weeklyBrief} onDismiss={onDismissWeeklyBrief} onDiscuss={onDiscussWeeklyBrief} />}
      </motion.div>
    </AnimatePresence>
  )
}