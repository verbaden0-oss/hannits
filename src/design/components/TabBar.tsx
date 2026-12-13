import { NavLink } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CalendarCheck, NotebookPen, ShieldCheck, Sparkles, Sun } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Icon } from './Icon'
import { hapticSelection } from '../haptics'
import { useMotion } from '../motion'
import { SCROLL_TOP_EVENT } from '../navigation'
import { ru } from '../../content/ru'

interface Tab {
  to: string
  label: string
  icon: LucideIcon
  /** Выделенная круглая кнопка: чат с Наставником открывается поверх вкладок. */
  orb?: boolean
}

export interface TabBarProps {
  tabs: Tab[]
}

/**
 * Плавающий таб-бар в духе iOS 26: стеклянная капсула над краем экрана.
 * Под активной вкладкой — капсула, которая перетекает пружиной к выбранной (layoutId),
 * иконка активной вкладки чуть подпрыгивает. В центре — круглая кнопка Наставника. Повторное касание активной вкладки прокручивает экран наверх.
 */
export function TabBar({ tabs }: TabBarProps) {
  const m = useMotion()
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-tabbar z-40 flex items-center px-2">
      <div className="glass pointer-events-auto flex h-[var(--stride-tabbar-height)] flex-1 items-stretch rounded-full border border-separator p-0.5 tabbar-depth">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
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
                'touch relative flex flex-1 flex-col items-center justify-center no-underline transition-colors duration-200',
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
                  <span className="ai-orb flex size-full items-center justify-center rounded-full text-on-accent">
                    <Icon icon={tab.icon} size={18} strokeWidth={2.1} />
                  </span>
                </motion.span>
                <span className="relative max-w-full truncate text-tab-label font-semibold">{tab.label}</span>
              </>
            ) : (
              <>
                {isActive && (
                  <motion.span layoutId="tabbar-capsule" transition={m.springSnappy} className="tab-pill absolute inset-0 rounded-full bg-accent/15" aria-hidden="true" />
                )}
                <motion.span
                  className="relative flex"
                  whileTap={m.pressSoft.whileTap}
                  animate={{ scale: isActive ? 1.16 : 1, y: isActive ? -1.5 : 0, rotate: !m.reduced && isActive && tab.icon === Sun ? 22 : 0 }}
                  transition={m.springBounce}
                >
                  <Icon icon={tab.icon} size={22} strokeWidth={isActive ? 2.35 : 1.85} />
                </motion.span>
                <span className={['relative max-w-full truncate text-tab-label', isActive ? 'font-semibold' : 'font-medium'].join(' ')}>{tab.label}</span>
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

