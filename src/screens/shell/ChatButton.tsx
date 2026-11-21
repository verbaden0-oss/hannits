import { MessageCircle } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { openChatSheet } from '../../design/navigation'
import { useCoach } from '../../state/coach'

/** Кнопка открытия шторки Чата с Наставником в шапке вкладок (44×44 px) с точкой-индикатором предложений. */
export function ChatButton() {
  const coach = useCoach()
  const hasInbox = coach.smartBridge.inbox.length > 0

  return (
    <button
      type="button"
      onClick={() => {
        haptic()
        openChatSheet()
      }}
      aria-label={ru.coachAi.chat.openAria}
      className="touch relative flex items-center justify-center text-accent"
    >
      <Icon icon={MessageCircle} size={22} />
      {hasInbox && (
        <span
          className="absolute right-1 top-1 size-1 rounded-full bg-accent"
          aria-hidden="true"
        />
      )}
    </button>
  )
}
