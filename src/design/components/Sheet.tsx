import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { useMotion } from '../motion'
import { haptic } from '../haptics'
import { useRegisterSheet } from '../sheetDepth'
import { ChevronLeft, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { containDialogFocus } from '../dialogFocus'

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
  /** Открыть во весь экран (для Чата Наставника и полноэкранного просмотра Coping-карты). */
  fullScreen?: boolean
  /** Полноэкранная панель содержит собственную шапку с кнопкой закрытия. */
  ownHeader?: boolean
  /** Показать диалог по центру, не меняя раскладку плиток под ним. */
  centered?: boolean
  /** Кнопка «Назад» в шапке шторки: позволяет вернуться на предыдущий шаг без полного закрытия окна. */
  onBack?: () => void
}

/**
 * Шторка снизу: тянется за «ручку» (зона 44 px сверху), закрывается свайпом вниз,
 * касанием фона и клавишей Esc. Поля и прокрутка внутри не утаскивают шторку.
 */
export function Sheet({ open, onClose, onExitComplete, children, label, footer, fullScreen = false, ownHeader = false, centered = false, onBack }: SheetProps) {
  const m = useMotion()
  const controls = useDragControls()
  const panel = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  // Capture before child autoFocus moves focus into the form during commit.
  const previousFocus = useMemo(() => open && typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
    ? document.activeElement : null, [open])
  useRegisterSheet(open)

  useEffect(() => {
    if (!open || !panel.current) return
    return containDialogFocus(panel.current, () => closeRef.current(), previousFocus)
  }, [open, previousFocus])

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
            className={
              fullScreen
                ? 'absolute inset-x-0 bottom-[var(--stride-kb-offset)] flex flex-col bg-card pt-[env(safe-area-inset-top)] shadow-2xl outline-none'
                : centered
                  ? 'absolute left-1/2 top-1/2 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-card bg-card shadow-2xl outline-none'
                  : 'absolute inset-x-0 flex flex-col rounded-t-card border-t border-card-edge bg-card shadow-2xl outline-none'
            }
            style={
              fullScreen
                ? { height: 'var(--stride-vvh)', paddingBottom: 'var(--stride-safe-bottom-kb)' }
                : centered
                  ? {
                      top: 'calc(100% - var(--stride-kb-offset) - var(--stride-vvh) / 2)',
                      maxHeight: 'calc(var(--stride-vvh) * 0.85)',
                      paddingBottom: 'var(--stride-safe-bottom-kb)',
                    }
                  : {
                      bottom: 'var(--stride-kb-offset)',
                      maxHeight: 'calc(var(--stride-vvh) * 0.92)',
                      paddingBottom: 'var(--stride-safe-bottom-kb)',
                    }
            }
            variants={centered ? m.sheetCenter : m.sheet}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={m.spring}
            drag={fullScreen || centered ? false : 'y'}
            dragListener={false}
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (!fullScreen && !centered && (info.offset.y > 100 || info.velocity.y > 500)) onClose()
            }}
          >
            {fullScreen && ownHeader ? null : fullScreen || centered ? (
              <div className="flex h-[var(--stride-touch)] shrink-0 items-center justify-between px-1">
                {onBack ? (
                  <motion.button
                    type="button"
                    aria-label={ru.common.back}
                    whileTap={m.pressIcon.whileTap}
                    transition={m.spring}
                    onClick={() => {
                      haptic()
                      onBack()
                    }}
                    className="touch flex items-center justify-center rounded-full text-label-secondary"
                  >
                    <ChevronLeft size={22} aria-hidden="true" />
                  </motion.button>
                ) : (
                  <div className="size-[var(--stride-touch)]" />
                )}
                <motion.button
                  type="button"
                  aria-label={ru.common.close}
                  whileTap={m.pressIcon.whileTap}
                  transition={m.spring}
                  onClick={() => {
                    haptic()
                    onClose()
                  }}
                  className="touch flex items-center justify-center rounded-full text-label-secondary"
                >
                  <X size={22} aria-hidden="true" />
                </motion.button>
              </div>
            ) : (
              <div
                className="relative flex h-[var(--stride-touch)] shrink-0 cursor-grab touch-none items-start justify-center pt-1"
                onPointerDown={(e) => controls.start(e)}
              >
                {onBack && (
                  <motion.button
                    type="button"
                    aria-label={ru.common.back}
                    whileTap={m.pressIcon.whileTap}
                    transition={m.spring}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => {
                      haptic()
                      onBack()
                    }}
                    className="touch absolute left-1 top-0 flex items-center justify-center rounded-full text-label-secondary"
                  >
                    <ChevronLeft size={20} aria-hidden="true" />
                  </motion.button>
                )}
                <div className="h-[var(--stride-sheet-handle-height)] w-[var(--stride-sheet-handle-width)] rounded-full bg-separator" />
                <motion.button
                  type="button"
                  aria-label={ru.common.close}
                  whileTap={m.pressIcon.whileTap}
                  transition={m.spring}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => {
                    haptic()
                    onClose()
                  }}
                  className="touch absolute right-1 top-0 flex items-center justify-center rounded-full text-label-secondary"
                >
                  <X size={20} aria-hidden="true" />
                </motion.button>
              </div>
            )}
            <div className="flex min-h-0 flex-1 flex-col">
              <div className={fullScreen ? 'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain' : 'min-h-0 flex-1 overflow-y-auto overscroll-contain'}>
                {children}
              </div>
              {footer && <div className="shrink-0 px-2 pb-2 pt-1">{footer}</div>}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
