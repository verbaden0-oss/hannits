import { useState, type ReactNode } from 'react'
import { Check, MessageCircle, Sparkles, X } from 'lucide-react'
import { ActionMenu, type ActionMenuProps } from './ActionMenu'
import { FlipTile } from './FlipTile'
import { Icon } from './Icon'
import { ru } from '../../content/ru'
import { haptic } from '../haptics'
import { openChatSheet } from '../navigation'

export interface EntityAdvice {
  /** Полный заголовок / текст сущности. */
  fullText?: string
  /** Краткий персональный совет Наставника. */
  advice: string
  /** Затравка для диалога в чате Наставника. */
  discussPrompt?: string
}

export interface EntityTileProps {
  /** Перевёрнута ли плитка (выполнено / показан оборот). */
  flipped: boolean
  /** Плитка-переключатель (отметка привычки/задачи): aria-pressed = pressed ?? flipped. */
  toggle?: boolean
  /** Явное состояние aria-pressed для непереворачиваемых отметок (напр. зачёркнутая задача). */
  pressed?: boolean
  /** Приглушённая плитка (не по плану / завершено). */
  muted?: boolean
  /** Зачеркнуть заголовок на лице плитки (выполненная задача на месте). */
  strikethrough?: boolean
  /** На всю ширину сетки (две колонки). */
  wide?: boolean
  /** Размер плитки: default (156px), compact (120px) или mini (76px, горизонтальная строка). */
  size?: 'default' | 'compact' | 'mini'
  /** CSS-цвет оттенка оборота и полосы прогресса. */
  color?: string
  /** Подпись для экранного чтеца. */
  label: string
  /** Основное действие по тапу на тело плитки. */
  onPress?: () => void
  /** Верхний левый значок лица (иконка или кольцо прогресса). */
  leading: ReactNode
  /** Заголовок сущности (1–2 строки). */
  title: string
  /** Одна строка чистых метаданных (unboxed с «·»). */
  meta: ReactNode
  /** Необязательная полоса прогресса 0..1 (только для счётчиков / недельной цели). */
  progress?: number | null
  /** Произвольный оборот (для Целей и «Пути»); если не задан — стандартный оборот «Сделано». */
  back?: ReactNode
  /** Подпись статуса на стандартном обороте «Сделано». */
  doneMeta?: ReactNode
  /** Выпадающее меню действий в правом верхнем углу («…»). */
  menu?: ActionMenuProps
  /** Совет Наставника: при удержании плитка переворачивается к этой подсказке. */
  advice?: EntityAdvice
}

/**
 * Единая плитка сущности Stride (привычки, задачи, цели, навыки):
 * чистая 3-зонная иерархия лица, 3D-переворот на оборот и выпадающее меню «…».
 */
export function EntityTile({
  flipped,
  toggle = false,
  pressed,
  muted = false,
  strikethrough = false,
  wide = false,
  size = 'default',
  color,
  label,
  onPress,
  leading,
  title,
  meta,
  progress = null,
  back,
  doneMeta,
  menu,
  advice,
}: EntityTileProps) {
  const [adviceOpen, setAdviceOpen] = useState(false)
  const isMini = size === 'mini'
  const isCompact = size === 'compact'

  const handleTilePress = () => {
    if (adviceOpen) {
      setAdviceOpen(false)
      return
    }
    onPress?.()
  }

  const handleLongPress = advice
    ? () => {
        haptic(15)
        setAdviceOpen((prev) => !prev)
      }
    : undefined

  const frontFace = isMini ? (
    <div className={['flex h-full items-center gap-1.5', menu ? 'pr-5' : ''].join(' ')}>
      <div className="shrink-0">{leading}</div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={['truncate text-body font-semibold', strikethrough ? 'line-through opacity-75' : ''].join(' ')}>
          {title}
        </span>
        <span className="flex items-center gap-1 text-caption text-label-secondary">{meta}</span>
      </div>
    </div>
  ) : (
    <>
      <div className="flex items-start pr-5">{leading}</div>
      <span className={['mt-auto line-clamp-2 text-body font-semibold', strikethrough ? 'line-through opacity-75' : ''].join(' ')}>
        {title}
      </span>
      <span className="flex items-center gap-1 text-caption text-label-secondary">{meta}</span>
      {progress !== null && (
        <span className="mt-1 h-[var(--stride-progress-height)] w-full overflow-hidden rounded-full bg-fill" aria-hidden="true">
          <span
            className="block h-full rounded-full"
            style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%`, backgroundColor: color ?? 'var(--color-accent)' }}
          />
        </span>
      )}
    </>
  )

  const defaultBack = isMini ? (
    <div className={['flex h-full items-center gap-1.5', menu ? 'pr-5' : ''].join(' ')}>
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-on-accent"
        style={{ backgroundColor: color ?? 'var(--color-accent)' }}
      >
        <Icon icon={Check} size={20} strokeWidth={3} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body font-semibold">{title}</span>
        {doneMeta && <span className="flex items-center gap-1 text-caption text-label-secondary">{doneMeta}</span>}
      </div>
    </div>
  ) : (
    <>
      <span
        className={[
          'flex items-center justify-center rounded-full text-on-accent',
          isCompact ? 'size-8' : 'size-[var(--stride-tile-check)]',
        ].join(' ')}
        style={{ backgroundColor: color ?? 'var(--color-accent)' }}
      >
        <Icon icon={Check} size={isCompact ? 20 : 26} strokeWidth={3} />
      </span>
      <span className="mt-auto line-clamp-2 text-body font-semibold">{title}</span>
      {doneMeta && <span className="flex items-center gap-1 text-caption text-label-secondary">{doneMeta}</span>}
    </>
  )

  const adviceBack = advice ? (
    <div className="flex size-full flex-col justify-between overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-1 text-accent">
        <span className="flex items-center gap-1 text-tab-label font-bold uppercase tracking-wider">
          <Icon icon={Sparkles} size={13} className="shrink-0 text-accent" />
          <span>{ru.coachAi.habitAdvice.coachTitle}</span>
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setAdviceOpen(false)
          }}
          aria-label={ru.coachAi.habitAdvice.closeAria}
          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-card/60 text-label transition-colors"
        >
          <Icon icon={X} size={14} />
        </button>
      </div>
      <div className="my-auto flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto py-1 pr-0.5 text-left">
        {advice.fullText && (
          <span className="text-caption font-bold leading-tight text-label">
            {advice.fullText}
          </span>
        )}
        <p className="text-caption font-medium leading-snug text-label">
          {advice.advice}
        </p>
      </div>
      <div className="shrink-0 pt-1">
        {advice.discussPrompt ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              openChatSheet({ prompt: advice.discussPrompt })
            }}
            className="flex h-7 w-full items-center justify-center gap-1 rounded-full bg-accent px-2 text-tab-label font-semibold text-on-accent shadow-sm"
          >
            <Icon icon={MessageCircle} size={12} />
            <span className="truncate">{ru.coachAi.habitAdvice.discuss}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setAdviceOpen(false)
            }}
            className="flex h-7 w-full items-center justify-center rounded-full bg-fill px-2 text-tab-label font-semibold text-label"
          >
            {ru.common.close}
          </button>
        )}
      </div>
    </div>
  ) : null

  return (
    <FlipTile
      flipped={adviceOpen ? true : flipped}
      toggle={adviceOpen ? false : toggle}
      pressed={pressed}
      muted={muted}
      wide={wide}
      size={size}
      color={color}
      label={label}
      onPress={handleTilePress}
      onLongPress={handleLongPress}
      front={frontFace}
      back={adviceOpen ? adviceBack : (back ?? defaultBack)}
      corner={menu && !adviceOpen ? <ActionMenu {...menu} /> : undefined}
    />
  )
}
