import { useState, type ReactNode } from 'react'
import { Check, MessageCircle, Sparkles } from 'lucide-react'
import { ActionMenu, type ActionMenuProps } from './ActionMenu'
import { Button } from './Button'
import { FlipTile } from './FlipTile'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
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
  /** Совет Наставника: при удержании открывается увеличенный просмотр. */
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
    onPress?.()
  }

  const handleLongPress = advice
    ? () => {
        haptic(15)
        setAdviceOpen(true)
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

  return (
    <>
      <FlipTile
        flipped={flipped}
        toggle={toggle}
        pressed={pressed}
        muted={muted}
        wide={wide}
        size={size}
        color={color}
        label={label}
        onPress={handleTilePress}
        onLongPress={handleLongPress}
        front={frontFace}
        back={back ?? defaultBack}
        corner={menu ? <ActionMenu {...menu} /> : undefined}
      />
      {advice && (
        <Sheet
          centered
          open={adviceOpen}
          onClose={() => setAdviceOpen(false)}
          label={advice.fullText ?? title}
        >
          <div className="flex flex-col gap-2 px-2 pb-3 pt-0">
            <div className="flex items-start gap-1.5">
              <div className="mt-0.5 shrink-0">{leading}</div>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <h2 className="break-words text-title font-bold leading-tight text-label">
                  {advice.fullText ?? title}
                </h2>
                <span className="flex items-center gap-1 text-caption text-label-secondary">{meta}</span>
              </div>
            </div>
            <div className="rounded-card bg-fill px-1.5 py-1.5">
              <div className="mb-0.5 flex items-center gap-0.5 text-accent">
                <Icon icon={Sparkles} size={16} />
                <span className="text-tab-label font-bold">{ru.coachAi.habitAdvice.coachTitle}</span>
              </div>
              <p className="whitespace-pre-wrap break-words text-body leading-relaxed text-label">{advice.advice}</p>
            </div>
            {advice.discussPrompt ? (
              <Button
                onClick={() => {
                  setAdviceOpen(false)
                  openChatSheet({ prompt: advice.discussPrompt })
                }}
                className="w-full"
              >
                <Icon icon={MessageCircle} size={18} />
                {ru.coachAi.habitAdvice.discuss}
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setAdviceOpen(false)} className="w-full">
                {ru.common.close}
              </Button>
            )}
          </div>
        </Sheet>
      )}
    </>
  )
}
