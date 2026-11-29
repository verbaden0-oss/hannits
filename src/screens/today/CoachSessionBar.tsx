import { motion } from 'framer-motion'
import { Activity, BookOpen, GitBranch, MessageSquare, ShieldAlert, Waves } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import type { TherapySessionMode } from '../../db/types'
import { Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'

const MODE_ORDER: readonly TherapySessionMode[] = ['cbt_dialogue', 'urge_surfing', 'lapse_chain', 'checkin']

const MODE_ICON: Record<TherapySessionMode, LucideIcon> = {
  cbt_dialogue: MessageSquare,
  urge_surfing: Waves,
  lapse_chain: GitBranch,
  checkin: Activity,
}

export interface CoachSessionBarProps {
  activeMode: TherapySessionMode
  formulationOpen: boolean
  hasThoughtConsent: boolean
  recoveryEnabled: boolean
  onSelectMode: (mode: TherapySessionMode) => void
  onToggleFormulation: () => void
  onRequestThoughtConsent: () => void
}

export function CoachSessionBar({
  activeMode,
  formulationOpen,
  hasThoughtConsent,
  recoveryEnabled,
  onSelectMode,
  onToggleFormulation,
  onRequestThoughtConsent,
}: CoachSessionBarProps) {
  const m = useMotion()

  return (
    <div className="flex shrink-0 flex-col gap-1 pb-0.5">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-fill/75 px-2 py-0.5 text-tab-label font-medium text-label-secondary">
          <Icon icon={ShieldAlert} size={12} className="text-accent" />
          <span>{ru.coachAi.chat.therapy.aiCompanionBadge}</span>
        </span>
        <motion.button
          type="button"
          whileTap={m.press.whileTap}
          transition={m.spring}
          onClick={() => {
            haptic()
            onToggleFormulation()
          }}
          aria-pressed={formulationOpen}
          className={[
            'touch inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 text-caption font-semibold transition-colors',
            formulationOpen ? 'bg-accent text-on-accent' : 'bg-fill text-accent',
          ].join(' ')}
        >
          <Icon icon={BookOpen} size={14} />
          <span>{ru.coachAi.chat.therapy.formulationButton}</span>
        </motion.button>
      </div>

      <div className="agenda-filter-scroll -mx-0.5 flex gap-1 overflow-x-auto px-0.5">
        {MODE_ORDER.map((mode) => {
          const ModeIcon = MODE_ICON[mode]
          const selected = activeMode === mode && !formulationOpen
          return (
            <motion.button
              key={mode}
              type="button"
              whileTap={m.press.whileTap}
              transition={m.spring}
              onClick={() => {
                haptic()
                onSelectMode(mode)
              }}
              aria-pressed={selected}
              className={[
                'touch flex shrink-0 items-center gap-1 rounded-full px-2 text-caption font-medium transition-colors',
                selected ? 'bg-accent text-on-accent' : 'bg-fill/80 text-label',
              ].join(' ')}
            >
              <Icon icon={ModeIcon} size={14} className={selected ? 'text-on-accent' : 'text-accent'} />
              <span>{ru.coachAi.chat.therapy.modes[mode].label}</span>
            </motion.button>
          )
        })}
      </div>

      {recoveryEnabled && !hasThoughtConsent && (
        <motion.button
          type="button"
          whileTap={m.press.whileTap}
          transition={m.spring}
          onClick={() => {
            haptic()
            onRequestThoughtConsent()
          }}
          className="surface flex items-center justify-between gap-1 rounded-card border border-accent/25 px-2 py-1 text-left text-caption"
        >
          <span className="min-w-0 flex-1 text-label-secondary">{ru.coachAi.chat.therapy.consentPromptTitle}</span>
          <span className="shrink-0 font-semibold text-accent">{ru.coachAi.chat.therapy.consentPromptCta}</span>
        </motion.button>
      )}
    </div>
  )
}
