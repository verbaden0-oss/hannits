import { motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { openChatSheet } from '../../design/navigation'
import { useCoach } from '../../state/coach'

/** Кнопка открытия шторки Чата с Наставником в шапке вкладок (44×44 px) с точкой-индикатором предложений. */
export function ChatButton() {
  const m = useMotion()
  const coach = useCoach()
  const hasInbox = coach.smartBridge.inbox.length > 0

  return (
    <motion.button
      type="button"
      whileTap={m.pressIcon.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        openChatSheet()
      }}
      aria-label={ru.coachAi.chat.openAria}
      className="touch relative flex items-center justify-center text-accent"
    >
      <Icon icon={Sparkles} size={21} className="ai-spark" />
      {hasInbox && (
        <motion.span
          className="absolute right-1 top-1 size-1 rounded-full bg-accent"
          animate={m.reduced ? undefined : { scale: [1, 1.3, 1], opacity: [0.85, 1, 0.85] }}
          transition={m.reduced ? undefined : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden="true"
        />
      )}
    </motion.button>
  )
}
