import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { OPEN_CHAT_EVENT, type ChatSheetOptions, type ChatThoughtContext } from '../../design/navigation'
import { useCoach } from '../../state/coach'
import { useCoachAiStore } from '../../state/coachAi'
import { useSyncStore } from '../../state/sync'
import { useTherapyStore } from '../../state/therapy'
import { CoachChatSheet } from '../today/CoachChatSheet'

/**
 * Глобальная шторка Чата с ИИ-Наставником: вызывается с любой вкладки через openChatSheet().
 */
export function ChatHubSheet() {
  const navigate = useNavigate()
  const coach = useCoach()
  const aiEnabled = useCoachAiStore((s) => Boolean(s.settings?.enabled))
  const hasSession = useSyncStore((s) => Boolean(s.session?.token))
  const [open, setOpen] = useState(false)
  const [initialPrompt, setInitialPrompt] = useState<string | null>(null)
  const [thoughtContext, setThoughtContext] = useState<ChatThoughtContext | null>(null)

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<ChatSheetOptions>).detail ?? {}
      if (detail.mode) {
        void useTherapyStore.getState().setMode(detail.mode)
      }
      setInitialPrompt(detail.prompt ?? null)
      setThoughtContext(detail.thoughtContext ?? null)
      setOpen(true)
    }
    window.addEventListener(OPEN_CHAT_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen)
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    setInitialPrompt(null)
    setThoughtContext(null)
  }, [])

  return (
    <CoachChatSheet
      open={open}
      onClose={close}
      brief={coach.brief}
      snapshot={coach.chatSnapshot}
      clinicalContext={coach.clinicalContext}
      inbox={coach.smartBridge.inbox}
      chips={coach.smartBridge.chips}
      canUseAi={aiEnabled && hasSession}
      initialPrompt={initialPrompt}
      thoughtContext={thoughtContext}
      onNavigate={(to) => navigate(to)}
      onRecordBridgeEvent={coach.recordBridgeEvent}
    />
  )
}
