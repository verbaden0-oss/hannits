import { motion } from 'framer-motion'
import { ArrowUpLeft, HeartHandshake, MessagesSquare, Sun } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import '../../design/mentor.css'

const starterIcons = [Sun, MessagesSquare, HeartHandshake]
const chat = ru.coachAi.chat

/** Один знак для знакомства, ожидания ответа и подписи сообщения. */
export function CoachOrbit({ state }: { state: 'welcome' | 'thinking' | 'writing' | 'still' }) {
  return (
    <span className="mentor-orbit" data-state={state} aria-hidden="true">
      {state === 'welcome' && (
        <svg viewBox="0 0 240 144" fill="none" className="mentor-orbit-sky">
          <g stroke="currentColor" strokeWidth="0.9">
            <ellipse cx="120" cy="72" rx="107" ry="35" transform="rotate(-18 120 72)" opacity=".32" />
            <ellipse cx="120" cy="72" rx="94" ry="51" transform="rotate(21 120 72)" opacity=".19" />
          </g>
          <g fill="currentColor">
            <circle cx="29" cy="86" r="3.4" />
            <circle cx="197" cy="57" r="2.5" />
            <circle cx="186" cy="110" r="1.7" />
            <path d="M55 26Q56 33 62 34Q56 35 55 42Q54 35 48 34Q54 33 55 26M207 75Q208 80 212 81Q208 82 207 87Q206 82 202 81Q206 80 207 75" />
          </g>
        </svg>
      )}
      <span className="mentor-core">
        <svg viewBox="0 0 100 100" fill="currentColor">
          <path d="M48 19C52 41 56 46 78 50C56 54 52 59 48 81C44 59 40 54 18 50C40 46 44 41 48 19Z" />
          <path d="M72 18Q73 27 82 28Q73 29 72 38Q71 29 62 28Q71 27 72 18" />
        </svg>
      </span>
    </span>
  )
}

interface WelcomeProps {
  canUseAi: boolean
  previous?: string
  draft: string
  onChoose: (text: string) => void
}

export function CoachWelcome({ canUseAi, previous, draft, onChoose }: WelcomeProps) {
  const m = useMotion()
  const canReplace = !draft.trim() || chat.starters.some((item) => item.draft === draft)
  return (
    <section className="mentor-welcome mx-auto flex w-full max-w-md flex-col items-center gap-1 text-center">
      <CoachOrbit state="welcome" />
      <h2 className="text-balance text-title font-bold">{canUseAi ? chat.welcome : chat.setupTitle}</h2>
      <p className="text-pretty px-1 text-body text-label-secondary">{canUseAi ? chat.starterHint : chat.setupHint}</p>
      {previous && <p className="px-1 text-caption text-label-secondary">{previous}</p>}
      {canUseAi && (
        <div className="mt-1.5 flex w-full flex-col gap-1">
          {chat.starters.map(({ label, draft: prompt }, index) => (
            <motion.button
              key={label}
              type="button"
              disabled={!canReplace}
              aria-pressed={draft === prompt}
              whileTap={canReplace ? m.pressSoft.whileTap : undefined}
              transition={m.springSnappy}
              onClick={() => {
                haptic()
                onChoose(prompt)
              }}
              className="mentor-starter surface touch flex w-full items-center gap-1.5 rounded-card py-1 pl-1 pr-2 text-left text-body font-medium disabled:opacity-60"
            >
              <span className="grid size-[var(--stride-list-icon)] shrink-0 place-items-center rounded-full">
                <Icon icon={starterIcons[index]} size={19} />
              </span>
              <span className="min-w-0 flex-1">{label}</span>
              <Icon icon={ArrowUpLeft} size={17} className="shrink-0 text-label-secondary" />
            </motion.button>
          ))}
        </div>
      )}
    </section>
  )
}
