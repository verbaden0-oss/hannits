import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useMotionValue, useTransform } from 'framer-motion'
import { useLocation } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { ru } from '../../content/ru'
import { haptic } from '../haptics'
import { useMotion } from '../motion'
import { SCROLL_TOP_EVENT, rememberScroll, savedScroll, useGoBack, useSwipeBack } from '../navigation'
import { Icon } from './Icon'

export interface ScreenProps {
  title: string
  /** Компактная шапка с коротким названием при прокрутке. */
  compactTitle?: string
  /** Строка под заголовком (дата, подсказка). */
  subtitle?: string
  /** Куда вести «Назад»; без него кнопки нет. */
  back?: string | (() => void)
  /** Кнопка слева в шапке (для вкладок без back, например аватар профиля). */
  leading?: ReactNode
  /** Кнопка справа в шапке. */
  trailing?: ReactNode
  /** Экран вкладки: нижний отступ под таб-бар, память прокрутки, «касание вкладки — наверх». */
  tabbed?: boolean
  children: ReactNode
}

const COLLAPSE_AT = 36

/**
 * Экран с крупным заголовком iOS: при прокрутке крупный заголовок плавно тает и уменьшается,
 * а в стеклянной шапке проявляется маленький.
 */
export function Screen({ title, compactTitle, subtitle, back, leading, trailing, tabbed = false, children }: ScreenProps) {
  const m = useMotion()
  const [collapsed, setCollapsed] = useState(false)
  const scrollY = useMotionValue(0)
  const largeOpacity = useTransform(scrollY, [0, COLLAPSE_AT], [1, 0])
  const largeScale = useTransform(scrollY, [-80, 0, COLLAPSE_AT], [1.06, 1, 0.96])
  const largeY = useTransform(scrollY, [0, COLLAPSE_AT], [0, -6])
  const smallOpacity = useTransform(scrollY, [COLLAPSE_AT * 0.6, COLLAPSE_AT], [0, 1])
  const smallY = useTransform(scrollY, [COLLAPSE_AT * 0.6, COLLAPSE_AT], [5, 0])
  const scroller = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const routeBack = useGoBack(typeof back === 'string' ? back : '/today')
  useSwipeBack(typeof back === 'function' ? back : undefined)

  const goBack = () => {
    haptic()
    if (typeof back === 'function') back()
    else if (back) routeBack()
  }

  // Вкладка помнит прокрутку: вернулся на «Прогресс» — там же, где был.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!tabbed || !el) return
    el.scrollTop = savedScroll(pathname)
    scrollY.set(el.scrollTop)
    setCollapsed(el.scrollTop > COLLAPSE_AT)
    return () => rememberScroll(pathname, el.scrollTop)
  }, [tabbed, pathname, scrollY])

  // Повторное касание активной вкладки — плавно наверх (как в iOS).
  useEffect(() => {
    if (!tabbed) return
    const toTop = () => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
    window.addEventListener(SCROLL_TOP_EVENT, toTop)
    return () => window.removeEventListener(SCROLL_TOP_EVENT, toTop)
  }, [tabbed])

  return (
    <div className="relative h-full">
      <header
        className={[
          'absolute inset-x-0 top-0 z-30 flex items-center gap-1 px-1 pt-[env(safe-area-inset-top)] transition-[background-color,border-color] duration-200',
          collapsed ? 'glass border-b border-separator' : 'border-b border-transparent',
        ].join(' ')}
      >
        <div className="flex h-[var(--stride-touch)] w-full items-center">
          <div className="flex min-w-[var(--stride-touch)] flex-1 justify-start">
            {back ? (
              <motion.button
                type="button"
                whileTap={m.press.whileTap}
                transition={m.spring}
                onClick={goBack}
                className="touch -ml-0.5 flex items-center gap-0.5 pr-1 text-accent"
                aria-label={ru.screens.back}
              >
                <Icon icon={ChevronLeft} size={24} />
                <span className="text-body font-medium">{ru.screens.back}</span>
              </motion.button>
            ) : (
              leading
            )}
          </div>
          <motion.span className="truncate text-body font-semibold" style={{ opacity: smallOpacity, y: smallY }} aria-hidden={!collapsed}>
            {compactTitle ?? title}
          </motion.span>
          {/* Три кнопки не сжимаются: уступает место маленький заголовок */}
          <div className="flex min-w-max flex-1 justify-end">{trailing}</div>
        </div>
      </header>
      <div
        ref={scroller}
        className={['h-full overflow-y-auto overflow-x-hidden overscroll-contain', tabbed ? 'pb-tabbar' : 'pb-4'].join(' ')}
        onScroll={(e) => {
          const top = e.currentTarget.scrollTop
          scrollY.set(top)
          const next = top > COLLAPSE_AT
          if (next !== collapsed) setCollapsed(next)
        }}
      >
        <motion.div className="origin-left px-2 pt-[calc(env(safe-area-inset-top)+var(--stride-touch))]" style={{ opacity: largeOpacity, scale: largeScale, y: largeY }}>
          <h1 className={['max-w-full break-words font-bold', compactTitle ? 'text-title' : 'text-large-title'].join(' ')}>{title}</h1>
          {subtitle && <p className={compactTitle ? 'text-caption text-label-secondary' : 'text-body text-label-secondary'}>{subtitle}</p>}
        </motion.div>
        <motion.div
          initial={m.reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={m.springGentle}
          className={['stride-stagger flex flex-col gap-3 px-2', compactTitle ? 'mt-1' : 'mt-2'].join(' ')}
        >
          {children}
        </motion.div>
      </div>
    </div>
  )
}

/** Заголовок секции внутри экрана. */
export function SectionTitle({ children, trailing }: { children: ReactNode; trailing?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-1 px-1">
      <h2 className="min-w-0 text-title font-bold">{children}</h2>
      {trailing}
    </div>
  )
}
