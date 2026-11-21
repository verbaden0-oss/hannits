import { AnimatePresence, motion } from 'framer-motion'
import {
  Compass,
  HeartHandshake,
  ListChecks,
  MessageCircle,
  PartyPopper,
  Shield,
  ShieldAlert,
  Sparkles,
  Target,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon } from '../../design/components'
import { useMotion } from '../../design/motion'
import type { BridgeDomain, CoachTone } from '../../engine/coach'
import type { BridgeViewItem, CoachText } from '../../state/coach'

/** Иконка и цвет по тону реплики — Наставник «подаёт настроение» одним взглядом. */
const TONE_STYLE: Record<CoachTone, { icon: LucideIcon; wrap: string; accent: string }> = {
  calm: { icon: Compass, wrap: 'bg-accent/12', accent: 'text-accent' },
  warn: { icon: ShieldAlert, wrap: 'bg-warning/15', accent: 'text-warning' },
  win: { icon: PartyPopper, wrap: 'bg-ring-green/15', accent: 'text-ring-green-label' },
  grow: { icon: Sparkles, wrap: 'bg-ring-blue/15', accent: 'text-ring-blue-label' },
  care: { icon: HeartHandshake, wrap: 'bg-ring-red/15', accent: 'text-ring-red-label' },
}

const DOMAIN_ICON: Record<BridgeDomain, LucideIcon> = {
  today: Sparkles,
  plan: ListChecks,
  path: Target,
  recovery: Shield,
}

export interface CoachLineProps {
  line: CoachText
  source?: 'ai' | 'local'
  bridge?: BridgeViewItem | null
  hasInbox?: boolean
  onAsk?: () => void
  onBridgeApply?: (item: BridgeViewItem) => void
  onBridgeDismiss?: (item: BridgeViewItem) => void
}

/** Реплика Наставника на «Сегодня»: мягкая карточка + 1 встроенное предложение SmartBridge + вход в чат. */
export function CoachLine({
  line,
  source = 'local',
  bridge = null,
  hasInbox = false,
  onAsk,
  onBridgeApply,
  onBridgeDismiss,
}: CoachLineProps) {
  const m = useMotion()
  const style = TONE_STYLE[line.tone]
  const BridgeIcon = bridge ? DOMAIN_ICON[bridge.domain] : Sparkles

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={line.text}
        variants={m.fade}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={m.spring}
        className="surface flex flex-col gap-1.5 rounded-card p-2"
      >
        <div className="flex items-start gap-2">
          <span
            className={[
              'flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full',
              style.wrap,
              style.accent,
            ].join(' ')}
          >
            <Icon icon={style.icon} size={20} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-1 text-caption font-semibold uppercase text-label-secondary">
                <span>{ru.coach.title}</span>
                {source === 'ai' && (
                  <span className="rounded bg-accent/15 px-1 py-0.5 text-caption font-bold leading-none text-accent">
                    {ru.coachAi.badge}
                  </span>
                )}
              </span>
              {onAsk && (
                <button
                  type="button"
                  onClick={onAsk}
                  aria-label={ru.coachAi.chat.openAria}
                  className="touch -my-1.5 -mr-1 flex items-center gap-1 rounded-full px-1.5 text-caption font-semibold text-accent"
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
                  <span>{ru.coachAi.chat.open}</span>
                </button>
              )}
            </div>
            <p className="text-body leading-snug">{line.text}</p>
          </div>
        </div>

        {bridge && onBridgeApply && (
          <div className="flex items-center justify-between gap-1 rounded-field bg-fill px-1.5 py-1">
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <Icon icon={BridgeIcon} size={15} className="shrink-0 text-accent" />
              <span className="line-clamp-2 text-caption text-label">{bridge.title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => onBridgeApply(bridge)}
                className="touch rounded-full bg-card px-1.5 text-caption font-semibold text-accent"
              >
                {bridge.ctaLabel}
              </button>
              {onBridgeDismiss && (
                <button
                  type="button"
                  onClick={() => onBridgeDismiss(bridge)}
                  aria-label={ru.coachAi.bridge.dismissAria}
                  className="touch flex items-center justify-center text-label-secondary"
                >
                  <Icon icon={X} size={15} />
                </button>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  )
}
