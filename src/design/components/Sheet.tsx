import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { useMotion } from '../motion'
import { useRegisterSheet } from '../sheetDepth'

export interface SheetProps {
  open: boolean
  onClose: () => void
  /** Вызывается после завершения анимации закрытия — для чистого сброса состояния без скачков UI. */
  onExitComplete?: () => void
  children: ReactNode
  /** Подпись для экранного чтеца. */
  label?: string
  /** Закреплённая нижняя панель (кнопка сохранения) — не уезжает при прокрутке полей. */
  footer?: ReactNode
}

/**
 * Шторка снизу: тянется за «ручку» (зона 44 px сверху), закрывается свайпом вниз,
 * касанием фона и клавишей Esc. Поля и прокрутка внутри не утаскивают шторку.
 */
export function Sheet({ open, onClose, onExitComplete, children, label, footer }: SheetProps) {
  const m = useMotion()
  const controls = useDragControls()
  const panel = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useRegisterSheet(open)

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    panel.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus?.({ preventScroll: true })
    }
  }, [open])

  // Портал в body: экран под шторкой уменьшается (transform), а fixed-элемент внутри transform сжался бы вместе с ним.
  return createPortal(
    <AnimatePresence onExitComplete={onExitComplete}>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-scrim"
            variants={m.backdrop}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            tabIndex={-1}
            className="absolute inset-x-0 bottom-0 flex max-h-[88%] flex-col rounded-t-card bg-card pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none"
            variants={m.sheet}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={m.spring}
            drag="y"
            dragListener={false}
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) onClose()
            }}
          >
            <div
              className="flex h-[var(--stride-touch)] shrink-0 cursor-grab touch-none items-start justify-center pt-1"
              onPointerDown={(e) => controls.start(e)}
            >
              <div className="h-[var(--stride-sheet-handle-height)] w-[var(--stride-sheet-handle-width)] rounded-full bg-separator" />
            </div>
            <div className="-mt-2 flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
              {footer && <div className="shrink-0 px-2 pb-2 pt-1">{footer}</div>}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
