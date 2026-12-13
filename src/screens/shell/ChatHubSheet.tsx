import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { OPEN_CHAT_EVENT, type ChatOpenLoop, type ChatSheetOptions, type ChatThoughtContext } from '../../design/navigation'
import { useCoach } from '../../state/coach'
import { useCoachAiStore } from '../../state/coachAi'
import { useSyncStore } from '../../state/sync'
import { useTherapyStore } from '../../state/therapy'

const CoachChatSheet = lazy(() =>
  import('../today/CoachChatSheet').then((m) => ({ default: m.CoachChatSheet })),
)

interface ChatHubSheetBodyProps {
  open: boolean
  onClose: () => void
  initialPrompt: string | null
  thoughtContext: ChatThoughtContext | null
  openLoop: ChatOpenLoop | null
}

function ChatHubSheetBody({ open, onClose, initialPrompt, thoughtContext, openLoop }: ChatHubSheetBodyProps) {
  const navigate = useNavigate()
  const coach = useCoach()
  const aiEnabled = useCoachAiStore((s) => Boolean(s.settings?.enabled))
  const hasSession = useSyncStore((s) => Boolean(s.session?.token))

  return (
    <Suspense fallback={null}>
      <CoachChatSheet
        open={open}
        onClose={onClose}
        brief={coach.brief}
        snapshot={coach.chatSnapshot}
        clinicalContext={coach.clinicalContext}
        inbox={coach.smartBridge.inbox}

        canUseAi={aiEnabled && hasSession}
        initialPrompt={initialPrompt}
        thoughtContext={thoughtContext}
        openLoop={openLoop}
        onNavigate={(to) => navigate(to)}
        onRecordBridgeEvent={coach.recordBridgeEvent}
      />
    </Suspense>
  )
}

/**
 * Глобальная шторка Чата с ИИ-Наставником: вызывается с любой вкладки через openChatSheet().
 */
export function ChatHubSheet() {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [initialPrompt, setInitialPrompt] = useState<string | null>(null)
  const [thoughtContext, setThoughtContext] = useState<ChatThoughtContext | null>(null)
  const [openLoop, setOpenLoop] = useState<ChatOpenLoop | null>(null)

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<ChatSheetOptions>).detail ?? {}
      if (detail.mode) {
        void useTherapyStore.getState().setMode(detail.mode)
      }
      setInitialPrompt(detail.prompt ?? null)
      setThoughtContext(detail.thoughtContext ?? null)
      setOpenLoop(detail.openLoop ?? null)
      setMounted(true)
      setOpen(true)
    }
    window.addEventListener(OPEN_CHAT_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen)
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    setInitialPrompt(null)
    setThoughtContext(null)
    setOpenLoop(null)
  }, [])

  if (!mounted && !open) return null

  return (
    <ChatHubSheetBody
      open={open}
      onClose={close}
      initialPrompt={initialPrompt}
      thoughtContext={thoughtContext}
      openLoop={openLoop}
    />
  )
}
