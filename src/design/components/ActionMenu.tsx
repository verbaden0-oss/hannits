import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Ellipsis } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useMotion } from '../motion'
import { haptic } from '../haptics'
import { Icon } from './Icon'
import { containDialogFocus, focusableElements } from '../dialogFocus'

export interface ActionMenuQuickItem {
  id: string
  icon: LucideIcon
  label: string
  tone?: string
  onSelect: () => void
}

export interface ActionMenuItem {
  id: string
  icon: LucideIcon
  label: string
  hint?: string
  danger?: boolean
  dividerBefore?: boolean
  onSelect: () => void
}

export interface ActionMenuProps {
  /** Доступная подпись кнопки «…». */
  label: string
  /** Короткая верхняя полоса быстрых статусов (например, Мини / Заморозка / Пропуск). */
  quickItems?: readonly ActionMenuQuickItem[]
  items: readonly ActionMenuItem[]
}

const MENU_WIDTH = 232
const EDGE_GAP = 8
const ESTIMATED_HEIGHT = 280

/**
 * Компактное выпадающее меню действий плитки: открывается по кнопке «…» (44×44),
 * позиционируется у якоря без выхода за край 375 px, закрывается по фону и Esc.
 */
export function ActionMenu({ label, quickItems, items }: ActionMenuProps) {
  const m = useMotion()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<{ x: number; y: number; up: boolean }>({ x: EDGE_GAP, y: EDGE_GAP, up: false })

  const openMenu = () => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (rect) {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const x = Math.max(EDGE_GAP, Math.min(rect.right - MENU_WIDTH, vw - MENU_WIDTH - EDGE_GAP))
      const spaceBelow = vh - rect.bottom
      const up = spaceBelow < ESTIMATED_HEIGHT && rect.top > spaceBelow
      const y = up ? Math.max(EDGE_GAP, rect.top - EDGE_GAP) : Math.min(rect.bottom + 4, vh - EDGE_GAP)
      setCoords({ x, y, up })
    }
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const releaseFocus = menuRef.current ? containDialogFocus(menuRef.current, () => setOpen(false), triggerRef.current) : undefined
    const onScroll = (event: Event) => {
      if (!(event.target instanceof Node) || !menuRef.current?.contains(event.target)) setOpen(false)
    }
    const onResize = () => setOpen(false)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      releaseFocus?.()
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [open])

  const posStyle = {
    '--menu-x': `${coords.x}px`,
    '--menu-y': `${coords.y}px`,
    '--menu-max-height': `${Math.max(44, coords.up ? coords.y - EDGE_GAP : (typeof window === 'undefined' ? ESTIMATED_HEIGHT : window.innerHeight) - coords.y - EDGE_GAP)}px`,
  } as CSSProperties

  return (
    <>
      <motion.button
        ref={triggerRef}
        type="button"
        whileTap={m.pressIcon.whileTap}
        transition={m.spring}
        onClick={() => {
          haptic()
          openMenu()
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        className="touch flex items-center justify-center text-label-secondary"
      >
        <Icon icon={Ellipsis} size={22} />
      </motion.button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <div className="fixed inset-0 z-50">
              <div className="absolute inset-0" onClick={() => setOpen(false)} aria-hidden="true" />
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label={label}
                tabIndex={-1}
                onKeyDown={(event) => {
                  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || !menuRef.current) return
                  const elements = focusableElements(menuRef.current)
                  if (!elements.length) return
                  event.preventDefault()
                  const current = elements.indexOf(document.activeElement as HTMLElement)
                  const next = event.key === 'Home' ? 0 : event.key === 'End' ? elements.length - 1
                    : event.key === 'ArrowDown' ? (current + 1) % elements.length
                      : (current - 1 + elements.length) % elements.length
                  elements[next]?.focus()
                }}
                style={posStyle}
                initial={{ opacity: 0, scale: m.reduced ? 1 : 0.9, y: m.reduced ? 0 : coords.up ? 8 : -8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: m.reduced ? 1 : 0.94, y: m.reduced ? 0 : coords.up ? 4 : -4 }}
                transition={m.springSnappy}
                className={[
                  'surface glass fixed left-[var(--menu-x)] top-[var(--menu-y)] z-50 w-[var(--stride-menu-width)] max-w-[calc(100vw-var(--stride-space-2))] max-h-[var(--menu-max-height)] overflow-y-auto overscroll-contain rounded-card p-1 shadow-2xl',
                  coords.up ? '-translate-y-full origin-bottom-right' : 'origin-top-right',
                ].join(' ')}
              >
                {quickItems && quickItems.length > 0 && (
                  <div className="mb-1 flex gap-0.5 border-b border-separator/40 pb-1">
                    {quickItems.map((q) => (
                      <motion.button
                        key={q.id}
                        type="button"
                        role="menuitem"
                        whileTap={m.press.whileTap}
                        transition={m.spring}
                        onClick={() => {
                          setOpen(false)
                          q.onSelect()
                        }}
                        className="touch flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-button bg-background/80 px-1 py-1 text-center"
                      >
                        <Icon icon={q.icon} size={18} className={q.tone ?? 'text-accent'} />
                        <span className="whitespace-normal break-words text-tab-label font-medium text-label">{q.label}</span>
                      </motion.button>
                    ))}
                  </div>
                )}

                <ul className="flex flex-col">
                  {items.map((item) => (
                    <li key={item.id} className={item.dividerBefore ? 'mt-0.5 border-t border-separator/40 pt-0.5' : ''}>
                      <motion.button
                        type="button"
                        role="menuitem"
                        whileTap={m.press.whileTap}
                        transition={m.spring}
                        onClick={() => {
                          setOpen(false)
                          item.onSelect()
                        }}
                        className={[
                          'touch flex w-full items-center gap-1.5 rounded-button px-1.5 py-1 text-left',
                          item.danger ? 'text-danger' : 'text-label',
                        ].join(' ')}
                      >
                        <Icon icon={item.icon} size={18} className={item.danger ? 'shrink-0 text-danger' : 'shrink-0 text-accent'} />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="whitespace-normal break-words text-body font-medium">{item.label}</span>
                          {item.hint && <span className="whitespace-normal break-words text-caption text-label-secondary">{item.hint}</span>}
                        </span>
                      </motion.button>
                    </li>
                  ))}
                </ul>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
