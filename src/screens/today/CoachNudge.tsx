import { motion } from 'framer-motion'
import {
  Compass,
  HeartHandshake,
  MessageCircle,
  PartyPopper,
  ShieldAlert,
  Sparkles,
  X,
  Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Icon } from '../../design/components'
import { useMotion } from '../../design/motion'
import type { CoachAction, CoachTone } from '../../engine/coach'
import type { CoachText } from '../../state/coach'

const TONE_CONFIG: Record<CoachTone, { icon: LucideIcon; wrap: string; accent: string; border: string }> = {
  calm: { icon: Compass, wrap: 'bg-accent/12', accent: 'text-accent', border: 'border-accent/30' },
  warn: { icon: ShieldAlert, wrap: 'bg-warning/15', accent: 'text-warning', border: 'border-warning/30' },
  win: { icon: PartyPopper, wrap: 'bg-ring-green/15', accent: 'text-ring-green-label', border: 'border-ring-green/30' },
  grow: { icon: Sparkles, wrap: 'bg-ring-blue/15', accent: 'text-ring-blue-label', border: 'border-ring-blue/30' },
  care: { icon: HeartHandshake, wrap: 'bg-ring-red/15', accent: 'text-ring-red-label', border: 'border-ring-red/30' },
}

interface CoachNudgeProps {
  line: CoachText
  action: CoachAction | null
  source: 'ai' | 'local'
  hasInbox?: boolean
  onAsk?: () => void
  onAction?: (action: CoachAction) => void
  onDismiss: () => void
}

export function CoachNudge({ line, action, source, hasInbox = false, onAsk, onAction, onDismiss }: CoachNudgeProps) {
  const m = useMotion()
  const cfg = TONE_CONFIG[line.tone] ?? TONE_CONFIG.calm

  function actionLabel(act: CoachAction): string {
    switch (act.kind) {
      case 'openSos':
        return ru.coachAi.actions.openSos
      case 'miniHabit':
        return ru.coachAi.actions.miniHabit
      case 'levelUp':
        return ru.coachAi.actions.levelUp
      case 'openThought':
        return ru.coachAi.actions.openThought
      case 'openLapseReview':
        return ru.coachAi.actions.openLapseReview
    }
  }

  return (
    <motion.div
      variants={m.fade}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={m.spring}
      className="w-full"
    >
      <Card padding={2} className={['flex flex-col gap-1 border shadow-sm', cfg.border].join(' ')}>
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex min-w-0 flex-1 items-start gap-1.5">
            <span
              className={[
                'flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full',
                cfg.wrap,
                cfg.accent,
              ].join(' ')}
            >
              <Icon icon={cfg.icon} size={20} />
            </span>
            <div className="flex min-h-[var(--stride-list-icon)] min-w-0 flex-1 flex-col justify-center">
              <span className="flex items-center gap-1 text-caption font-semibold uppercase text-label-secondary">
                <span>{ru.coach.title}</span>
                {source === 'ai' && (
                  <span className="rounded bg-accent/15 px-1 py-0.5 text-caption font-bold leading-none text-accent">
                    {ru.coachAi.badge}
                  </span>
                )}
              </span>
            </div>
          </div>
          <div className="-my-1 -mr-1 flex shrink-0 items-center">
            {onAsk && (
              <button
                type="button"
                onClick={onAsk}
                aria-label={ru.coachAi.chat.details}
                className="touch flex items-center gap-0.5 rounded-full px-1 text-caption font-semibold text-accent"
              >
                <span className="relative flex items-center">
                  <Icon icon={MessageCircle} size={16} />
                  {hasInbox && (
                    <span
                      className="absolute -right-0.5 -top-0.5 size-1 rounded-full bg-accent"
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span>{ru.coachAi.chat.details}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              aria-label={ru.common.close}
              className="touch flex shrink-0 items-center justify-center text-label-secondary"
            >
              <Icon icon={X} size={18} />
            </button>
          </div>
        </div>

        <p className="text-body font-medium leading-snug">{line.text}</p>

        {action && onAction && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onAction(action)}
              className="touch flex items-center gap-1 rounded-full bg-accent px-2 text-caption font-semibold text-on-accent"
            >
              <Icon icon={Zap} size={15} />
              <span>{actionLabel(action)}</span>
            </button>
          </div>
        )}
      </Card>
    </motion.div>
  )
}
