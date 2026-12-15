import { useLayoutEffect, useRef } from 'react'
import { NavLink } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CalendarCheck, NotebookPen, ShieldCheck, Sparkles, Sun } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Icon } from './Icon'
import { hapticSelection } from '../haptics'
import { useMotion } from '../motion'
import { SCROLL_TOP_EVENT } from '../navigation'
import { ru } from '../../content/ru'
import './TabBar.css'

interface Tab {
  to: string
  label: string
  icon: LucideIcon
  /** Выделенная круглая кнопка: чат с Наставником открывается поверх вкладок. */
  orb?: boolean
}

export interface TabBarProps {
  tabs: Tab[]
  /** Есть непрочитанные предложения Наставника — показать индикатор на центральной сфере. */
  hasCoachInbox?: boolean
}

/**
 * Плавающий таб-бар в духе iOS 26: стеклянная капсула над краем экрана.
 * Под активной вкладкой — капсула, которая перетекает пружиной к выбранной (layoutId),
 * иконка активной вкладки чуть подпрыгивает. В центре — круглая кнопка Наставника. Повторное касание активной вкладки прокручивает экран наверх.
 */
export function TabBar({ tabs, hasCoachInbox = false }: TabBarProps) {
  const m = useMotion()
  const bar = useRef<HTMLElement>(null)

  // pb-tabbar оставляет место под реальную высоту панели, в том числе под второй ряд.
  useLayoutEffect(() => {
    const nav = bar.current
    if (!nav) return
    const root = document.documentElement.style
    const measure = () => root.setProperty('--stride-tabbar-height', `${nav.offsetHeight}px`)
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    measure()
    return () => {
      observer.disconnect()
      root.removeProperty('--stride-tabbar-height')
    }
  }, [])

  return (
    <nav ref={bar} className="stride-tabs pointer-events-none fixed inset-x-0 bottom-tabbar z-40 px-2 text-tab-label">
      <div className="stride-tabs-track glass pointer-events-auto grid items-stretch rounded-full border border-card-edge p-0.5 tabbar-depth">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            aria-label={tab.orb ? (hasCoachInbox ? ru.tabs.chatInboxLabel : ru.tabs.chatLabel) : undefined}
            onClick={(e) => {
              const active = e.currentTarget.getAttribute('aria-current') === 'page'
              hapticSelection()
              if (active) {
                e.preventDefault()
                window.dispatchEvent(new Event(SCROLL_TOP_EVENT))
              }
            }}
            className={({ isActive }) =>
              [
                'touch relative flex flex-col items-center justify-center whitespace-nowrap no-underline transition-colors duration-200',
                tab.orb ? 'stride-tabs-chat' : '',
                isActive || tab.orb ? 'text-accent' : 'text-label-secondary',
              ].join(' ')
            }
          >
            {({ isActive }) => tab.orb ? (
              <>
                <motion.span
                  whileTap={m.pressIcon.whileTap}
                  animate={m.reduced ? undefined : { scale: isActive ? 1.08 : 1, y: isActive ? -2 : 0 }}
                  transition={m.springBounce}
                  className="relative -mt-[var(--stride-tab-orb-lift)] flex size-[var(--stride-tab-orb)]"
                >
                  <span className="ai-orb flex size-full items-center justify-center rounded-full">
                    <Icon icon={tab.icon} size={18} strokeWidth={2.1} />
                  </span>
                  {hasCoachInbox && (
                    <motion.span
                      data-testid="tabbar-coach-badge"
                      className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-ring-red ring-2 ring-card"
                      animate={m.reduced ? undefined : { scale: [1, 1.25, 1], opacity: [0.85, 1, 0.85] }}
                      transition={m.reduced ? undefined : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                      aria-hidden="true"
                    />
                  )}
                </motion.span>
                <span className="stride-tabs-full relative font-semibold" aria-hidden="true">{tab.label}</span>
                <span className="stride-tabs-short relative font-semibold" aria-hidden="true">{ru.tabs.chat}</span>
              </>
            ) : (
              <>
                {isActive && (
                  <motion.span layoutId="tabbar-capsule" transition={m.springSnappy} className="tab-pill absolute inset-0 rounded-full bg-accent-soft" aria-hidden="true" />
                )}
                <motion.span
                  className="relative flex"
                  whileTap={m.pressSoft.whileTap}
                  animate={
                    m.reduced
                      ? { scale: 1, y: 0, rotate: 0 }
                      : { scale: isActive ? 1.16 : 1, y: isActive ? -1.5 : 0, rotate: isActive && tab.icon === Sun ? 22 : 0 }
                  }
                  transition={m.springBounce}
                >
                  <Icon icon={tab.icon} size={22} strokeWidth={isActive ? 2.35 : 1.85} />
                </motion.span>
                <span className={isActive ? 'relative font-semibold' : 'relative font-medium'}>{tab.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export const mainTabs: Tab[] = [
  { to: '/today', label: ru.tabs.today, icon: Sun },
  { to: '/plan', label: ru.tabs.plan, icon: CalendarCheck },
  { to: '/chat', label: ru.screens.chat, icon: Sparkles, orb: true },
  { to: '/journal', label: ru.tabs.journal, icon: NotebookPen },
  { to: '/recovery', label: ru.tabs.recovery, icon: ShieldCheck },
]

