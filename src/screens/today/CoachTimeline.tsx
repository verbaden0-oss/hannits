import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown } from 'lucide-react'
import { ru } from '../../content/ru'
import { IconButton } from '../../design/components'

interface TimelineProps {
  children: ReactNode
  hasMessages: boolean
  sending: boolean
  sessionId: string | null
}

/** Следуем за ответом только пока читатель остаётся внизу переписки. */
export function CoachTimeline({ children, hasMessages, sending, sessionId }: TimelineProps) {
  const scroll = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const touchStartY = useRef<number | null>(null)
  const [showLatest, setShowLatest] = useState(false)

  const toLatest = () => {
    follow.current = true
    setShowLatest(false)
    const el = scroll.current
    if (el) el.scrollTop = el.scrollHeight
  }

  useLayoutEffect(() => {
    const el = scroll.current
    if (!el || !content.current) return
    if (!hasMessages) {
      el.scrollTop = 0
      setShowLatest(false)
      return
    }
    toLatest()
    // Учитываем и потоковый текст, и изменение высоты поля ввода.
    const observer = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight
    })
    observer.observe(content.current)
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMessages, sessionId])

  useLayoutEffect(() => {
    if (sending) toLatest()
  }, [sending])

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroll}
        className="h-full overflow-y-auto overscroll-contain px-2"
        onTouchStart={(event) => {
          touchStartY.current = event.touches[0]?.clientY ?? null
        }}
        onTouchMove={(event) => {
          if (touchStartY.current === null) return
          const currentY = event.touches[0]?.clientY
          if (currentY !== undefined && currentY - touchStartY.current > 28) {
            touchStartY.current = null
            const active = document.activeElement
            if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) {
              active.blur()
            }
          }
        }}
        onTouchEnd={() => {
          touchStartY.current = null
        }}
        onScroll={(event) => {
          if (!hasMessages) return
          const el = event.currentTarget
          follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 40
          setShowLatest(!follow.current)
        }}
      >
        <div ref={content} className="flex min-h-full flex-col gap-2 py-1.5">
          {children}
        </div>
      </div>
      {showLatest && (
        <div className="absolute inset-x-0 bottom-1 mx-auto w-fit rounded-full bg-card shadow-md">
          <IconButton icon={ArrowDown} label={ru.coachAi.chat.latest} onClick={toLatest} />
        </div>
      )}
    </div>
  )
}
