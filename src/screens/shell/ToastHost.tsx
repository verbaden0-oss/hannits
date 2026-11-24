import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useUiStore } from '../../state/ui'
import { useMotion } from '../../design/motion'

const TOAST_MS = 2600
/** С кнопкой «Отменить» — дольше: нужно успеть прочитать и нажать. */
const TOAST_ACTION_MS = 5000
/** Одновременно на экране — не больше двух; остальные ждут в очереди, их таймер ещё не идёт. */
const VISIBLE = 2

function ToastTimer({ id, ms }: { id: number; ms: number }) {
  const dismiss = useUiStore((s) => s.dismiss)
  useEffect(() => {
    const timer = setTimeout(() => dismiss(id), ms)
    return () => clearTimeout(timer)
  }, [id, ms, dismiss])
  return null
}

/** Тосты сверху экрана: матовое стекло, исчезают сами по очереди, касание закрывает. */
export function ToastHost() {
  const toasts = useUiStore((s) => s.toasts)
  const dismiss = useUiStore((s) => s.dismiss)
  const m = useMotion()
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+var(--stride-touch))] z-[80] flex flex-col items-center gap-1 px-2 pt-1"
    >
      <AnimatePresence>
        {toasts.slice(0, VISIBLE).map((t) => (
          <motion.div
            key={t.id}
            role="status"
            layout
            initial={{ opacity: 0, y: -28, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.94 }}
            transition={m.springSnappy}
            onClick={() => dismiss(t.id)}
            className="glass pointer-events-auto flex max-w-full items-center gap-1.5 rounded-card border border-separator py-1 pl-2.5 pr-2.5 text-sm font-medium shadow-lg"
          >
            <ToastTimer id={t.id} ms={t.action ? TOAST_ACTION_MS : TOAST_MS} />
            <span className="text-center">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  t.action?.run()
                  dismiss(t.id)
                }}
                className="touch -my-1 shrink-0 font-semibold text-accent"
              >
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
