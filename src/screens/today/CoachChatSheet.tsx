import { useEffect, useRef, useState } from 'react'
import { Loader2, MessageCircle, Send } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon, Sheet } from '../../design/components'
import type { CoachChatMessage } from '../../db/coach'
import type { CoachBriefV1 } from '../../engine/coach/brief'
import { detectCrisis } from '../../engine/coach/crisis'
import { useCoachAiStore } from '../../state/coachAi'
import { useRecoveryStore } from '../../state/recovery'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { CrisisCard } from '../plan/CrisisCard'

const MAX_USER_TURNS = 5

export interface CoachChatSheetProps {
  open: boolean
  onClose: () => void
  brief: CoachBriefV1 | null
}

/** Короткий диалог с Наставником (до 5 сообщений за сессию, 0 хранения логов на сервере). */
export function CoachChatSheet({ open, onClose, brief }: CoachChatSheetProps) {
  const token = useSyncStore((s) => s.session?.token ?? null)
  const recoveryPlan = useRecoveryStore((s) => s.plan)
  const sendChatTurn = useCoachAiStore((s) => s.sendChatTurn)
  const toast = useUiStore((s) => s.toast)

  const [messages, setMessages] = useState<CoachChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [crisisActive, setCrisisActive] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort()
      abortRef.current = null
      return
    }
    setMessages([])
    setDraft('')
    setSending(false)
    setCrisisActive(false)
  }, [open])

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [open, messages.length, sending])

  const userTurns = messages.filter((m) => m.role === 'user').length
  const limitReached = userTurns >= MAX_USER_TURNS

  const submit = async () => {
    const clean = draft.trim()
    if (clean.length < 2 || sending || limitReached || !token) return

    if (detectCrisis(clean, ru.coachAi.lexicon.crisis)) {
      setCrisisActive(true)
      return
    }

    const nextHistory = [...messages]
    const withUser: CoachChatMessage[] = [...messages, { role: 'user', text: clean }]
    setMessages(withUser)
    setDraft('')
    setSending(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await sendChatTurn(
        { message: clean, history: nextHistory, brief },
        token,
        controller.signal,
      )
      if (res?.crisis) {
        setCrisisActive(true)
        return
      }
      if (res?.reply) {
        setMessages((prev) => [...prev, { role: 'assistant', text: res.reply! }])
      } else {
        toast(ru.coachAi.chat.error)
      }
    } catch {
      if (!controller.signal.aborted) toast(ru.coachAi.chat.error)
    } finally {
      setSending(false)
      abortRef.current = null
    }
  }

  return (
    <Sheet open={open} onClose={onClose} label={ru.coachAi.chat.title}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <div className="flex items-start gap-1.5">
          <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Icon icon={MessageCircle} size={20} />
          </span>
          <div className="flex min-w-0 flex-col">
            <h2 className="text-title font-bold">{ru.coachAi.chat.title}</h2>
            <p className="text-caption text-label-secondary">{ru.coachAi.chat.subtitle}</p>
          </div>
        </div>

        {crisisActive && (
          <CrisisCard supportContact={recoveryPlan.supportContact} onClose={() => setCrisisActive(false)} />
        )}

        <div className="flex max-h-[42vh] flex-col gap-1 overflow-y-auto py-0.5">
          {messages.length === 0 ? (
            <Card padding={2}>
              <p className="text-body text-label-secondary">{ru.coachAi.chat.empty}</p>
            </Card>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={[
                  'rounded-card px-2 py-1.5 text-body leading-snug',
                  m.role === 'user'
                    ? 'ml-4 self-end bg-accent text-white'
                    : 'mr-4 self-start bg-surface-muted text-label',
                ].join(' ')}
              >
                {m.text}
              </div>
            ))
          )}
          {sending && (
            <div className="mr-4 flex items-center gap-1 self-start rounded-card bg-surface-muted px-2 py-1.5 text-caption text-label-secondary">
              <Icon icon={Loader2} size={14} />
              <span>{ru.coachAi.chat.thinking}</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {limitReached ? (
          <Card padding={2}>
            <p className="text-caption text-label-secondary">{ru.coachAi.chat.limitReached}</p>
          </Card>
        ) : (
          <form
            className="flex items-end gap-1 pt-0.5"
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
          >
            <textarea
              className="field min-h-[44px] flex-1 resize-none bg-background"
              rows={2}
              maxLength={400}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={ru.coachAi.chat.placeholder}
              aria-label={ru.coachAi.chat.placeholder}
            />
            <Button
              type="submit"
              disabled={draft.trim().length < 2 || sending}
              aria-label={ru.coachAi.chat.send}
            >
              <Icon icon={Send} size={18} />
            </Button>
          </form>
        )}
      </div>
    </Sheet>
  )
}
