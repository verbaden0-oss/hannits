import { motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import { ru } from '../../content/ru'
import { IconButton } from '../../design/components'
import { useMotion } from '../../design/motion'
import { openChatSheet } from '../../design/navigation'
import { useHasCoachInbox } from '../../state/coach'

/** Кнопка открытия шторки Чата с Наставником в шапке вкладок (44×44 px) с точкой-индикатором предложений. */
export function ChatButton() {
  const m = useMotion()
  const hasInbox = useHasCoachInbox()

  return (
    <IconButton
      icon={Sparkles}
      iconClassName="ai-spark"
      label={ru.coachAi.chat.openAria}
      onClick={() => openChatSheet()}
      badge={
        hasInbox ? (
          <motion.span
            className="absolute right-0.5 top-0.5 size-1 rounded-full bg-accent ring-2 ring-background"
            animate={m.reduced ? undefined : { scale: [1, 1.3, 1], opacity: [0.85, 1, 0.85] }}
            transition={m.reduced ? undefined : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            aria-hidden="true"
          />
        ) : undefined
      }
    />
  )
}
