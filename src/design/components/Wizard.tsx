import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion, type Transition, type Variants } from 'framer-motion'
import { ChevronLeft, Info, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { haptic } from '../haptics'
import { useMotion } from '../motion'
import { useSwipeBack } from '../navigation'
import { Button } from './Button'
import { Icon } from './Icon'

/** Смена шага — упругая короткая пружина с микро-масштабом. */
const STEP_TRANSITION: Transition = { type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }

const stepVariants: Variants = {
  initial: (dir: number) => ({ opacity: 0, x: dir * 28, scale: 0.985 }),
  animate: { opacity: 1, x: 0, scale: 1 },
  exit: (dir: number) => ({ opacity: 0, x: dir * -28, scale: 0.985 }),
}

export interface WizardProps {
  step: number
  total: number
  title: string
  hint?: string
  /** Подробное пояснение по иконке ⓘ. */
  info?: string
  /** Без него кнопки «Назад» нет (первый шаг онбординга). */
  onBack?: () => void
  /** Быстрый выход из мастера с любого шага без прокликивания «Назад». */
  onCancel?: () => void
  onNext: () => void
  nextLabel?: string
  nextDisabled?: boolean
  children: ReactNode
}

/**
 * Мастер «один вопрос на экран» (SPEC): тонкая полоска прогресса вверху,
 * подсказка одной строкой, «Далее» внизу под большим пальцем.
 */
export function Wizard({ step, total, title, hint, info, onBack, onCancel, onNext, nextLabel, nextDisabled, children }: WizardProps) {
  const m = useMotion()
  const reduced = useReducedMotion() ?? false
  const [infoOpen, setInfoOpen] = useState(false)
  // Направление смены шага: вперёд — новый шаг справа, назад — слева.
  const prevStep = useRef(step)
  const direction = step >= prevStep.current ? 1 : -1
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (prevStep.current !== step) scroller.current?.scrollTo({ top: 0 })
    prevStep.current = step
    setInfoOpen(false)
  }, [step])
  // Свайп от края в мастере — шаг назад; на первом шаге онбординга (нет «Назад») выключен.
  useSwipeBack(onBack ?? null)

  return (
    <div className="flex h-full flex-col">
      <div className="px-1 pt-[env(safe-area-inset-top)]">
        <div className="flex h-[var(--stride-touch)] items-center gap-1">
          {onBack ? (
            <motion.button
              type="button"
              whileTap={m.pressIcon.whileTap}
              transition={m.spring}
              onClick={() => {
                haptic()
                onBack()
              }}
              className="touch flex items-center justify-center text-accent"
              aria-label={ru.screens.back}
            >
              <Icon icon={ChevronLeft} size={26} />
            </motion.button>
          ) : (
            <span className="w-[var(--stride-touch)]" />
          )}
          <div
            className="h-[var(--stride-progress-height)] flex-1 overflow-hidden rounded-full bg-fill"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={step}
            aria-label={ru.common.step(step, total)}
          >
            <motion.div
              className="h-full rounded-full bg-accent control-toggle-on"
              initial={false}
              animate={{ width: `${(step / total) * 100}%` }}
              transition={m.spring}
            />
          </div>
          <div className="flex items-center gap-0.5">
            <span className="px-0.5 text-caption tabular-nums text-label-secondary">
              {step}/{total}
            </span>
            {onCancel && step > 1 ? (
              <motion.button
                type="button"
                whileTap={m.pressIcon.whileTap}
                transition={m.spring}
                onClick={() => {
                  haptic()
                  onCancel()
                }}
                aria-label={ru.common.close}
                className="touch flex items-center justify-center rounded-full text-label-secondary"
              >
                <Icon icon={X} size={20} />
              </motion.button>
            ) : null}
          </div>
        </div>
      </div>

      <div ref={scroller} className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            variants={reduced ? m.fade : stepVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={STEP_TRANSITION}
            className="flex flex-col gap-3 px-2 pb-3 pt-2"
          >
            <div className="flex flex-col gap-1">
              <h1 className="text-large-title font-bold">{title}</h1>
              {hint && (
                <div className="flex items-start gap-1 text-body text-label-secondary">
                  <p className="flex-1">{hint}</p>
                  {info && (
                    <button
                      type="button"
                      onClick={() => setInfoOpen((v) => !v)}
                      className="touch -my-1 flex items-center justify-center text-accent"
                      aria-label={ru.common.more}
                      aria-expanded={infoOpen}
                    >
                      <Icon icon={Info} size={20} />
                    </button>
                  )}
                </div>
              )}
              <AnimatePresence initial={false}>
                {info && infoOpen && (
                  <motion.p
                    variants={m.fade}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="rounded-button bg-card p-2 text-caption text-label-secondary"
                  >
                    {info}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
            {children}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="px-2 pb-[calc(env(safe-area-inset-bottom)+var(--stride-space-2))] pt-1">
        <Button className="w-full" onClick={onNext} disabled={nextDisabled}>
          {nextLabel ?? ru.common.next}
        </Button>
      </div>
    </div>
  )
}
