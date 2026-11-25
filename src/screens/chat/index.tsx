import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Brain } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon, Screen } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { useCoach } from '../../state/coach'
import { useCoachAiStore } from '../../state/coachAi'
import { MAX_COACH_MEMORY, useCoachMemoryStore } from '../../state/coachMemory'
import { useSyncStore } from '../../state/sync'
import { CoachChatPanel } from '../today/CoachChatSheet'

/** Вкладка «Чат» — полноэкранный командный центр Наставника с SmartBridge и памятью на устройстве. */
export function ChatScreen() {
  const navigate = useNavigate()
  const location = useLocation()
  const m = useMotion()
  const coach = useCoach()
  const aiEnabled = useCoachAiStore((s) => Boolean(s.settings?.enabled))
  const hasSession = useSyncStore((s) => Boolean(s.session?.token))
  const memoryCount = useCoachMemoryStore((s) => s.notes.length)
  const [memoryOpen, setMemoryOpen] = useState(false)

  const initialPrompt = (location.state as { prompt?: string } | null)?.prompt ?? null
  const canUseAi = aiEnabled && hasSession

  return (
    <Screen
      title={memoryOpen ? ru.coachAi.chat.memoryTitle : ru.screens.chat}
      subtitle={ru.coachAi.chat.subtitle}
      back={memoryOpen ? () => setMemoryOpen(false) : '/today'}
      trailing={
        <motion.button
          type="button"
          whileTap={m.press.whileTap}
          transition={m.spring}
          onClick={() => {
            haptic()
            setMemoryOpen((v) => !v)
          }}
          aria-pressed={memoryOpen}
          className={[
            'touch flex items-center gap-0.5 rounded-full px-1.5 text-caption font-semibold transition-colors',
            memoryOpen ? 'bg-accent text-on-accent' : 'bg-fill text-accent',
          ].join(' ')}
        >
          <Icon icon={Brain} size={15} />
          <span>{ru.coachAi.chat.memoryButton(memoryCount, MAX_COACH_MEMORY)}</span>
        </motion.button>
      }
    >
      <CoachChatPanel
        active
        variant="page"
        memoryOpen={memoryOpen}
        onToggleMemory={() => setMemoryOpen((v) => !v)}
        brief={coach.brief}
        snapshot={coach.chatSnapshot}
        inbox={coach.smartBridge.inbox}
        chips={coach.smartBridge.chips}
        canUseAi={canUseAi}
        initialPrompt={initialPrompt}
        onNavigate={(to) => navigate(to)}
        onRecordBridgeEvent={coach.recordBridgeEvent}
      />
    </Screen>
  )
}
