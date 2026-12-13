import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { RotateCcw } from 'lucide-react'
import { ru } from '../../content/ru'
import type { TherapySessionMode } from '../../db/types'
import { Icon, Screen } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { ChatThoughtContext } from '../../design/navigation'
import { useCoach } from '../../state/coach'
import { useCoachAiStore } from '../../state/coachAi'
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
  const [search] = useSearchParams()
  const sessionId = search.get('session')
  const selectSession = useTherapyStore((s) => s.selectSession)
  const sessionMissing = useTherapyStore(
    (s) => Boolean(sessionId && s.loaded && !s.sessions.some((item) => item.id === sessionId)),
  )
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

  // Ссылка на источник ответа открывает нужную сессию.
  useEffect(() => {
    if (sessionId && !sessionMissing) void selectSession(sessionId)
  }, [sessionId, sessionMissing, selectSession])

  return (
    <Screen
      title={memoryOpen ? ru.coachAi.chat.memoryTitle : ru.screens.chat}
      subtitle={ru.coachAi.chat.subtitle}
      back={memoryOpen ? () => setMemoryOpen(false) : '/today'}
      trailing={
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
      }
    >
      {sessionMissing && (
        <p role="status" className="text-caption text-label-secondary">
          {ru.coachAi.sources.sessionMissing}
        </p>
      )}
      <CoachChatPanel
        key={location.key}
        active
        variant="page"
        initialFormulationOpen={sessionMissing || search.get('open') === 'formulation'}
        memoryOpen={memoryOpen}
        onToggleMemory={() => setMemoryOpen((v) => !v)}
        brief={coach.brief}
        snapshot={coach.chatSnapshot}
        clinicalContext={coach.clinicalContext}
        inbox={coach.smartBridge.inbox}
        canUseAi={canUseAi}
        initialPrompt={initialPrompt}
        thoughtContext={thoughtContext}
        onNavigate={(to) => navigate(to)}
        onRecordBridgeEvent={coach.recordBridgeEvent}
      />
    </Screen>
  )
}
