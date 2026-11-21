import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { ActionMenu, type ActionMenuProps } from './ActionMenu'
import { FlipTile } from './FlipTile'
import { Icon } from './Icon'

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
}: EntityTileProps) {
  const frontFace = (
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

  const defaultBack = (
    <>
      <span
        className="flex size-[var(--stride-tile-check)] items-center justify-center rounded-full text-on-accent"
        style={{ backgroundColor: color ?? 'var(--color-accent)' }}
      >
        <Icon icon={Check} size={26} strokeWidth={3} />
      </span>
      <span className="mt-auto line-clamp-2 text-body font-semibold">{title}</span>
      {doneMeta && <span className="flex items-center gap-1 text-caption text-label-secondary">{doneMeta}</span>}
    </>
  )

  return (
    <FlipTile
      flipped={flipped}
      toggle={toggle}
      pressed={pressed}
      muted={muted}
      wide={wide}
      color={color}
      label={label}
      onPress={onPress}
      front={frontFace}
      back={back ?? defaultBack}
      corner={menu ? <ActionMenu {...menu} /> : undefined}
    />
  )
}
