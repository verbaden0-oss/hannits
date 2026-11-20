import type { TargetAndTransition, Transition, Variants } from 'framer-motion'
import { useReducedMotion } from 'framer-motion'

/** Пружина по умолчанию (SPEC): stiffness 400, damping 30. */
export const spring: Transition = { type: 'spring', stiffness: 400, damping: 30 }

/** Нажатие: кнопка сжимается до 0.96 (SPEC). */
export const pressScale = 0.96

/** Плавное появление — замена всех анимаций при prefers-reduced-motion. */
export const fade: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
}

/** Переход между экранами: сдвиг справа, как в iOS. */
export const screen: Variants = {
  initial: { opacity: 0, x: 32 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -32 },
}

/**
 * Стек экранов как в iOS. custom = направление: 1 — вперёд (новый экран въезжает справа поверх),
 * −1 — назад (верхний экран уезжает вправо, нижний возвращается из сдвига −30%).
 */
export const stack: Variants = {
  enter: (dir: number) => ({ x: dir > 0 ? '100%' : '-30%', zIndex: dir > 0 ? 2 : 1 }),
  center: { x: 0 },
  exit: (dir: number) => ({ x: dir > 0 ? '-30%' : '100%', zIndex: dir > 0 ? 1 : 2 }),
}

/** Стек при prefers-reduced-motion — только появление. */
export const stackFade: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1 },
  exit: { opacity: 0 },
}

/** Шторка: выезжает снизу. */
export const sheet: Variants = {
  initial: { y: '100%' },
  animate: { y: 0 },
  exit: { y: '100%' },
}

/** Фон под шторкой: затемнение. */
export const backdrop: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
}

/** Во сколько раз фон уменьшается, когда открыта шторка (SPEC). */
export const backdropScale = 0.96

/** Переворот плитки: мягче основной пружины, с лёгкой «отдачей» на финише. */
export const flip: Transition = { type: 'spring', stiffness: 260, damping: 22 }

export interface MotionPresets {
  spring: Transition
  /** Переворот плитки; при reduced-motion — мгновенно (стороны меняются появлением). */
  flip: Transition
  /** Пользователь просит меньше движения: 3D-повороты заменяются сменой прозрачности. */
  reduced: boolean
  press: { whileTap: TargetAndTransition }
  screen: Variants
  sheet: Variants
  backdrop: Variants
  fade: Variants
  stack: Variants
}

/** Чистая функция выбора пресетов: при prefers-reduced-motion остаётся только появление. */
export function resolveMotion(reduced: boolean): MotionPresets {
  if (reduced) {
    return {
      spring: { duration: 0 },
      flip: { duration: 0.2 },
      reduced: true,
      press: { whileTap: {} },
      screen: fade,
      sheet: fade,
      backdrop: fade,
      fade,
      stack: stackFade,
    }
  }
  return {
    spring,
    flip,
    reduced: false,
    press: { whileTap: { scale: pressScale } },
    screen,
    sheet,
    backdrop,
    fade,
    stack,
  }
}

/** Хук для компонентов: сам заменяет анимации плавным появлением при prefers-reduced-motion. */
export function useMotion(): MotionPresets {
  return resolveMotion(useReducedMotion() ?? false)
}
