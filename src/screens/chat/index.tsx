import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Brain, RotateCcw } from 'lucide-react'
import { ru } from '../../content/ru'
import type { TherapySessionMode } from '../../db/types'
import { Icon, Screen } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { ChatThoughtContext } from '../../design/navigation'
import { useCoach } from '../../state/coach'
import { useCoachAiStore } from '../../state/coachAi'
import { MAX_COACH_MEMORY, useCoachMemoryStore } from '../../state/coachMemory'
import { useSyncStore } from '../../state/sync'
import { useTherapyStore } from '../../state/therapy'
import { CoachChatPanel } from '../today/CoachChatSheet'

interface ChatLocationState {
  prompt?: string
  mode?: TherapySessionMode
  thoughtContext?: ChatThoughtContext
}

/** Вкладка «Чат» — полноэкранный кабинет живого КПТ-психолога и Чат-Диспетчера. */
export function ChatScreen() {
  const navigate = useNavigate()
  const location = useLocation()
  const m = useMotion()
  const coach = useCoach()
  const aiEnabled = useCoachAiStore((s) => Boolean(s.settings?.enabled))
  const hasSession = useSyncStore((s) => Boolean(s.session?.token))
  const memoryCount = useCoachMemoryStore((s) => s.notes.length)
  const startNewSession = useTherapyStore((s) => s.startNewSession)
  const setMode = useTherapyStore((s) => s.setMode)
  const activeMode = useTherapyStore((s) => s.activeMode)
  const [memoryOpen, setMemoryOpen] = useState(false)

  const state = (location.state as ChatLocationState | null) ?? null
  const initialPrompt = state?.prompt ?? null
  const thoughtContext = state?.thoughtContext ?? null
  const canUseAi = aiEnabled && hasSession

  useEffect(() => {
    if (state?.mode) {
      void setMode(state.mode)
    }
  }, [state?.mode, setMode])

  return (
    <Screen
      title={memoryOpen ? ru.coachAi.chat.memoryTitle : ru.screens.chat}
      subtitle={ru.coachAi.chat.subtitle}
      back={memoryOpen ? () => setMemoryOpen(false) : '/today'}
      trailing={
        <div className="flex items-center gap-1">
          {!memoryOpen && (
            <motion.button
              type="button"
              whileTap={m.pressIcon.whileTap}
              transition={m.spring}
              onClick={() => {
                haptic()
                void startNewSession(activeMode)
              }}
              aria-label={ru.coachAi.chat.therapy.newSession}
              className="touch flex size-[var(--stride-touch)] items-center justify-center rounded-full bg-fill text-label-secondary"
            >
              <Icon icon={RotateCcw} size={17} />
            </motion.button>
          )}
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
        </div>
      }
    >
      <CoachChatPanel
        active
        variant="page"
        memoryOpen={memoryOpen}
        onToggleMemory={() => setMemoryOpen((v) => !v)}
        brief={coach.brief}
        snapshot={coach.chatSnapshot}
        clinicalContext={coach.clinicalContext}
        inbox={coach.smartBridge.inbox}
        chips={coach.smartBridge.chips}
        canUseAi={canUseAi}
        initialPrompt={initialPrompt}
        thoughtContext={thoughtContext}
        onNavigate={(to) => navigate(to)}
        onRecordBridgeEvent={coach.recordBridgeEvent}
      />
    </Screen>
  )
}
