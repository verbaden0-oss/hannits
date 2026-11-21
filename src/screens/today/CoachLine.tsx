import { AnimatePresence, motion } from 'framer-motion'
import { Sparkles, ShieldAlert, PartyPopper, Compass, HeartHandshake } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon } from '../../design/components'
import { useMotion } from '../../design/motion'
import type { CoachTone } from '../../engine/coach'
import type { CoachText } from '../../state/coach'

/** Иконка и цвет по тону реплики — Наставник «подаёт настроение» одним взглядом. */
const TONE_STYLE: Record<CoachTone, { icon: LucideIcon; wrap: string; accent: string }> = {
  calm: { icon: Compass, wrap: 'bg-accent/12', accent: 'text-accent' },
  warn: { icon: ShieldAlert, wrap: 'bg-warning/15', accent: 'text-warning' },
  win: { icon: PartyPopper, wrap: 'bg-ring-green/15', accent: 'text-ring-green-label' },
  grow: { icon: Sparkles, wrap: 'bg-ring-blue/15', accent: 'text-ring-blue-label' },
  care: { icon: HeartHandshake, wrap: 'bg-ring-red/15', accent: 'text-ring-red-label' },
}

/** Реплика Наставника на «Сегодня»: мягкая карточка со значком по тону и текстом. */
export function CoachLine({ line, source = 'local' }: { line: CoachText; source?: 'ai' | 'local' }) {
  const m = useMotion()
  const style = TONE_STYLE[line.tone]
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={line.text}
        variants={m.fade}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={m.spring}
        className="surface flex items-start gap-2 rounded-card p-2"
      >
        <span className={['flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full', style.wrap, style.accent].join(' ')}>
          <Icon icon={style.icon} size={20} />
        </span>
        <span className="flex flex-col">
          <span className="flex items-center gap-1 text-caption font-semibold uppercase text-label-secondary">
            <span>{ru.coach.title}</span>
            {source === 'ai' && (
              <span className="rounded bg-accent/15 px-1 py-0.5 text-caption font-bold leading-none text-accent">
                {ru.coachAi.badge}
              </span>
            )}
          </span>
          <span className="text-body">{line.text}</span>
        </span>
      </motion.div>
    </AnimatePresence>
  )
}
