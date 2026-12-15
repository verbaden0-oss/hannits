import { useEffect } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ru } from '../../content/ru'
import type { TherapySessionMode } from '../../db/types'
import { useGoBack, type ChatThoughtContext } from '../../design/navigation'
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
  const coach = useCoach()
  const aiEnabled = useCoachAiStore((s) => Boolean(s.settings?.enabled))
  const hasSession = useSyncStore((s) => Boolean(s.session?.token))
  const [search] = useSearchParams()
  const sessionId = search.get('session')
  const selectSession = useTherapyStore((s) => s.selectSession)
  const sessionMissing = useTherapyStore(
    (s) => Boolean(sessionId && s.loaded && !s.sessions.some((item) => item.id === sessionId)),
  )
  const goBack = useGoBack('/today')
  const setMode = useTherapyStore((s) => s.setMode)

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
    <div
      className="absolute inset-x-0 bottom-[var(--stride-kb-offset)] flex min-h-0 flex-col pt-[env(safe-area-inset-top)]"
      style={{ height: 'var(--stride-vvh)', paddingBottom: 'var(--stride-safe-bottom-kb)' }}
    >
      {sessionMissing && (
        <p role="status" className="mx-auto w-full max-w-2xl px-2 pt-1 text-caption text-label-secondary">
          {ru.coachAi.sources.sessionMissing}
        </p>
      )}
      <CoachChatPanel
        key={location.key}
        active
        variant="page"
        initialFormulationOpen={sessionMissing || search.get('open') === 'formulation'}
        onBack={goBack}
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
    </div>
  )
}
