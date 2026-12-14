import { motion } from 'framer-motion'
import { ArrowUp, MessageSquarePlus } from 'lucide-react'
import { useLayoutEffect, type RefObject } from 'react'
import { Button, Icon } from '../../design/components'
import { useMotion } from '../../design/motion'
import { ru } from '../../content/ru'

export interface CoachComposerProps {
  limitReached: boolean
  sending: boolean
  draft: string
  textareaRef: RefObject<HTMLTextAreaElement | null>
  onDraftChange: (value: string) => void
  onSend: (text: string) => void
  onStartNewSession: () => void
}

export function CoachComposer({
  limitReached, sending, draft, textareaRef, onDraftChange, onSend, onStartNewSession,
}: CoachComposerProps) {
  const m = useMotion()
  const ready = !sending && draft.trim().length >= 2
  const chat = ru.coachAi.chat

  // Черновик может появиться и по нажатию на подсказку, без события ввода.
  useLayoutEffect(() => {
    const field = textareaRef.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight}px`
  }, [draft, textareaRef, limitReached])

  if (limitReached) {
    return (
      <div className="flex max-h-[40%] shrink-0 flex-col gap-1 overflow-y-auto">
        <p className="text-caption text-label-secondary">{chat.therapy.sessionLimitReached}</p>
        <Button variant="secondary" disabled={sending} onClick={onStartNewSession}>
          <Icon icon={MessageSquarePlus} size={17} />
          <span>{chat.therapy.newSession}</span>
        </Button>
      </div>
    )
  }

  return (
    <form
      className="mentor-composer flex shrink-0 items-end gap-1 p-0.5 pl-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) onSend(draft)
      }}
    >
      <textarea
        ref={textareaRef}
        className="min-h-[var(--stride-touch)] min-w-0 flex-1 resize-none bg-transparent py-1.5 leading-snug outline-none placeholder:text-label-secondary"
        rows={1}
        maxLength={3000}
        value={draft}
        onChange={(event) => onDraftChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            if (ready) onSend(draft)
          }
        }}
        placeholder={chat.placeholder}
        aria-label={chat.placeholder}
      />
      <motion.button
        type="submit"
        disabled={!ready}
        whileTap={ready ? m.pressIcon.whileTap : undefined}
        transition={m.spring}
        aria-label={chat.send}
        className={`touch flex size-[var(--stride-touch)] shrink-0 items-center justify-center rounded-full ${ready ? 'control-primary bg-accent text-on-accent' : 'bg-fill text-label-secondary'}`}
      >
        <Icon icon={ArrowUp} size={22} strokeWidth={2.5} />
      </motion.button>
    </form>
  )
}
