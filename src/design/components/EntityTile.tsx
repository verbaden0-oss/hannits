import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Check, LoaderCircle, MessageCircle, Sparkles } from 'lucide-react'
import { ActionMenu, type ActionMenuProps } from './ActionMenu'
import { Button } from './Button'
import { FlipTile } from './FlipTile'
import { HABIT_COLORS, habitColor } from './HabitIcon'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { Sources } from './Sources'
import type { CoachSource } from '../../db/types'
import { ru } from '../../content/ru'
import { haptic } from '../haptics'
import { useMotion } from '../motion'
import { openChatSheet } from '../navigation'

// У колец и привычек яркая заливка в обеих темах. Акцент и предупреждения меняют тон вместе с темой.
const brightFills = new Set([...HABIT_COLORS.map(habitColor), 'var(--color-ring-red)', 'var(--color-ring-green)', 'var(--color-ring-blue)'])

export interface EntityAdvice {
  /** Полный заголовок / текст сущности. */
  fullText?: string
  /** Краткий персональный совет Наставника. */
  advice: string
  /** Затравка для диалога в чате Наставника. */
  discussPrompt?: string
}

export interface EntityAdviceRequestResult {
  status: 'generated' | 'disabled' | 'offline' | 'unavailable'
  advice?: string
  /** Записи, на которые опирался совет. */
  sources?: CoachSource[]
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
  /** Запрос DeepSeek выполняется только после явного удержания плитки. */
  requestAdvice?: () => Promise<EntityAdviceRequestResult>
  /** Смена содержимого карточки сбрасывает ответ для предыдущей версии. */
  requestAdviceKey?: string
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
  requestAdvice,
  requestAdviceKey,
}: EntityTileProps) {
  const m = useMotion()
  const [adviceOpen, setAdviceOpen] = useState(false)
  const [adviceMounted, setAdviceMounted] = useState(false)
  const [generatedAdvice, setGeneratedAdvice] = useState<{ text: string; sources?: CoachSource[] } | null>(null)
  const [adviceRequestState, setAdviceRequestState] = useState<EntityAdviceRequestResult['status'] | 'idle' | 'loading'>('idle')
  const requestInFlight = useRef(false)
  const requestAttempted = useRef(false)
  const isMini = size === 'mini'
  const isCompact = size === 'compact'

  useEffect(() => {
    setGeneratedAdvice(null)
    setAdviceRequestState('idle')
    requestInFlight.current = false
    requestAttempted.current = false
  }, [requestAdviceKey])

  const loadAdvice = async (retry = false) => {
    if (!requestAdvice || requestInFlight.current || generatedAdvice) return
    if (requestAttempted.current && !retry) return
    requestInFlight.current = true
    requestAttempted.current = true
    setAdviceRequestState('loading')
    try {
      const result = await requestAdvice()
      setAdviceRequestState(result.status)
      if (result.status === 'generated' && result.advice?.trim()) {
        setGeneratedAdvice({ text: result.advice.trim(), sources: result.sources })
      } else if (result.status === 'disabled') {
        requestAttempted.current = false
      }
    } catch {
      setAdviceRequestState('unavailable')
    } finally {
      requestInFlight.current = false
    }
  }

  const handleTilePress = () => {
    onPress?.()
  }

  const handleLongPress = advice
    ? () => {
        haptic(15)
        setAdviceMounted(true)
        setAdviceOpen(true)
        void loadAdvice()
      }
    : undefined

  // Приглушаем только заголовок и насыщенность значка. Общая прозрачность снижала контраст даже у отметки.
  const titleStyle = [muted ? '[color:var(--stride-color-tile-caption)]' : '', strikethrough ? 'line-through' : ''].join(' ')
  const frontFace = isMini ? (
    <div className={['flex h-full items-center gap-1.5', menu ? 'pr-5' : ''].join(' ')}>
      <div className={muted ? 'shrink-0 saturate-50' : 'shrink-0'}>{leading}</div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={['line-clamp-2 text-body font-semibold leading-tight', titleStyle].join(' ')}>
          {title}
        </span>
        <span className="flex items-center gap-1 text-caption text-label-secondary">{meta}</span>
      </div>
    </div>
  ) : (
    <>
      <div className={['flex items-start pr-5', muted ? 'saturate-50' : ''].join(' ')}>{leading}</div>
      <span className={['mt-auto line-clamp-2 text-body font-semibold leading-snug', titleStyle].join(' ')}>
        {title}
      </span>
      <span className="flex items-center gap-1 text-caption text-label-secondary">{meta}</span>
      {progress !== null && (
        <span className="mt-1 h-[var(--stride-progress-height)] w-full overflow-hidden rounded-full bg-fill" aria-hidden="true">
          <motion.span
            className="block size-full rounded-full"
            initial={false}
            animate={{ x: `${(Math.min(1, Math.max(0, progress)) - 1) * 100}%` }}
            transition={m.springGentle}
            style={{ backgroundColor: color ?? 'var(--color-accent)' }}
          />
        </span>
      )}
    </>
  )

  const checkFill = color ?? 'var(--color-accent)'
  const check = (
    <motion.span
      initial={false}
      animate={flipped && !m.reduced ? { scale: [0.6, 1.08, 1], rotate: [-12, 0, 0] } : { scale: 1, rotate: 0 }}
      transition={m.springBounce}
      className={[
        'flex shrink-0 items-center justify-center rounded-full',
        brightFills.has(checkFill) ? 'text-check-on' : 'text-on-accent',
        isMini || isCompact ? 'size-8' : 'size-[var(--stride-tile-check)]',
      ].join(' ')}
      style={{ backgroundColor: checkFill }}
    >
      <Icon icon={Check} size={isMini || isCompact ? 20 : 26} strokeWidth={3} />
    </motion.span>
  )
  const doneCaption = doneMeta && (
    <span className="flex items-center gap-1 text-caption [color:var(--stride-color-tile-caption)] [--color-warning:var(--stride-color-tile-streak)]">
      {doneMeta}
    </span>
  )
  const defaultBack = isMini ? (
    <div className={['flex h-full items-center gap-1.5', menu ? 'pr-5' : ''].join(' ')}>
      {check}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-body font-semibold leading-tight">{title}</span>
        {doneCaption}
      </div>
    </div>
  ) : (
    <>
      {check}
      <span className="mt-auto line-clamp-2 text-body font-semibold leading-snug">{title}</span>
      {doneCaption}
    </>
  )

  return (
    <>
      <FlipTile
        flipped={flipped}
        toggle={toggle}
        pressed={pressed}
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
      {advice && (adviceMounted || adviceOpen) && (
        <Sheet
          centered
          open={adviceOpen}
          onClose={() => setAdviceOpen(false)}
          onExitComplete={() => setAdviceMounted(false)}
          label={advice.fullText ?? title}
        >
          <div className="flex flex-col gap-2 px-2 pb-3 pt-0">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="min-w-0 whitespace-normal break-words text-title font-bold leading-tight text-label [overflow-wrap:anywhere]">
                {advice.fullText ?? title}
              </h2>
              <span className="flex min-w-0 items-center gap-1 text-caption text-label-secondary">{meta}</span>
            </div>
            <div className="rounded-card bg-fill px-1.5 py-1.5">
              <div className="mb-0.5 flex items-center gap-0.5 text-accent">
                <Icon icon={Sparkles} size={16} />
                <span className="text-tab-label font-bold">
                  {requestAdvice && adviceRequestState === 'generated'
                    ? ru.coachAi.habitAdvice.tileAdvice.generatedTitle
                    : requestAdvice
                      ? ru.coachAi.habitAdvice.tileAdvice.localTitle
                      : ru.coachAi.habitAdvice.coachTitle}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-body leading-relaxed text-label">
                {generatedAdvice?.text ?? advice.advice}
              </p>
              <Sources sources={generatedAdvice?.sources} onFollow={() => setAdviceOpen(false)} />
              {requestAdvice && adviceRequestState === 'loading' && (
                <p className="mt-1 flex items-center gap-1 text-caption text-label-secondary" role="status" aria-live="polite">
                  <Icon icon={LoaderCircle} size={14} className="animate-spin" />
                  {ru.coachAi.habitAdvice.tileAdvice.loading}
                </p>
              )}
              {requestAdvice && adviceRequestState === 'disabled' && (
                <p className="mt-1 text-caption text-label-secondary" role="status" aria-live="polite">
                  {ru.coachAi.habitAdvice.tileAdvice.disabled}
                </p>
              )}
              {requestAdvice && adviceRequestState === 'offline' && (
                <div className="mt-1 flex flex-col gap-1">
                  <p className="text-caption text-label-secondary" role="status" aria-live="polite">
                    {ru.coachAi.habitAdvice.tileAdvice.offline}
                  </p>
                  <Button variant="secondary" onClick={() => void loadAdvice(true)} className="w-full">
                    {ru.coachAi.habitAdvice.tileAdvice.retry}
                  </Button>
                </div>
              )}
              {requestAdvice && adviceRequestState === 'unavailable' && (
                <div className="mt-1 flex flex-col gap-1">
                  <p className="text-caption text-label-secondary" role="status" aria-live="polite">
                    {ru.coachAi.habitAdvice.tileAdvice.unavailable}
                  </p>
                  <Button variant="secondary" onClick={() => void loadAdvice(true)} className="w-full">
                    {ru.coachAi.habitAdvice.tileAdvice.retry}
                  </Button>
                </div>
              )}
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
