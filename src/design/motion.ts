import type { TargetAndTransition, Transition, Variants } from 'framer-motion'
import { useReducedMotion } from 'framer-motion'

/** Пружина по умолчанию (SPEC): stiffness 400, damping 30. */
export const spring: Transition = { type: 'spring', stiffness: 400, damping: 30 }

/** Быстрая тактильная пружина для сегментов, тумблеров и капсулы таб-бара. */
export const springSnappy: Transition = { type: 'spring', stiffness: 520, damping: 34, mass: 0.85 }

/** Мягкая органичная пружина для колец, полос прогресса и крупных карточек. */
export const springGentle: Transition = { type: 'spring', stiffness: 260, damping: 28, mass: 1 }

/** Упругая пружина с лёгким отскоком для галочек, бейджей и активных иконок. */
export const springBounce: Transition = { type: 'spring', stiffness: 460, damping: 22 }

/** Нажатие: кнопка сжимается до 0.96 (SPEC). */
export const pressScale = 0.96

/** Микро-нажатие для круглых иконок и чипов. */
export const pressIconScale = 0.9

/** Мягкое нажатие для сегментов и широких строк. */
export const pressSoftScale = 0.98

/** Вылет пузыря сообщения пользователя снизу-справа с лёгким пружинным масштабом. */
export const bubbleUser: Variants = {
  initial: { opacity: 0, y: 16, scale: 0.92 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -6, scale: 0.94 },
}

/** Плавное появление ответа Наставника снизу-слева. */
export const bubbleAssistant: Variants = {
  initial: { opacity: 0, y: 14, scale: 0.95 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.95 },
}

/** Пружинное появление чипов и карточек действий. */
export const chipPop: Variants = {
  initial: { opacity: 0, y: 8, scale: 0.93 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.92 },
}

/** Плавная смена внутренних вкладок, шагов практикумов и карточек. */
export const stageSlide: Variants = {
  initial: { opacity: 0, y: 10, scale: 0.985 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -8, scale: 0.985 },
}

/** Появление карточки обратной связи, разбора или инсайта. */
export const cardReveal: Variants = {
  initial: { opacity: 0, y: 12, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -6, scale: 0.96 },
}

/** Упругое появление галочки или значка завершения. */
export const checkPop: Variants = {
  initial: { opacity: 0, scale: 0.45, rotate: -14 },
  animate: { opacity: 1, scale: 1, rotate: 0 },
  exit: { opacity: 0, scale: 0.6 },
}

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
 * Стек экранов как в iOS 26. custom = направление: 1 — вперёд (новый экран въезжает справа поверх),
 * −1 — назад (верхний экран уезжает вправо, нижний возвращается из сдвига −28% и масштаба 0.97).
 */
export const stack: Variants = {
  enter: (dir: number) => ({
    x: dir > 0 ? '100%' : '-28%',
    scale: dir > 0 ? 1 : 0.97,
    zIndex: dir > 0 ? 2 : 1,
  }),
  center: { x: 0, scale: 1 },
  exit: (dir: number) => ({
    x: dir > 0 ? '-28%' : '100%',
    scale: dir > 0 ? 0.97 : 1,
    zIndex: dir > 0 ? 1 : 2,
  }),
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

/** Плитка-предпросмотр: увеличивается по центру с мягким подъёмом, не сдвигая соседние плитки. */
export const sheetCenter: Variants = {
  initial: { opacity: 0, scale: 0.92, y: 10 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.95, y: 6 },
}

/** Фон под шторкой: затемнение. */
export const backdrop: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
}

/** Во сколько раз фон уменьшается, когда открыта шторка (SPEC). */
export const backdropScale = 0.96

/** Переворот плитки: упругая 3D-пружина с естественным доводчиком. */
export const flip: Transition = { type: 'spring', stiffness: 300, damping: 24, mass: 0.9 }

export interface MotionPresets {
  spring: Transition
  springSnappy: Transition
  springGentle: Transition
  springBounce: Transition
  /** Переворот плитки; при reduced-motion — мгновенно (стороны меняются появлением). */
  flip: Transition
  /** Пользователь просит меньше движения: 3D-повороты заменяются сменой прозрачности. */
  reduced: boolean
  press: { whileTap: TargetAndTransition }
  pressIcon: { whileTap: TargetAndTransition }
  pressSoft: { whileTap: TargetAndTransition }
  screen: Variants
  sheet: Variants
  sheetCenter: Variants
  backdrop: Variants
  fade: Variants
  stack: Variants
  bubbleUser: Variants
  bubbleAssistant: Variants
  chipPop: Variants
  stageSlide: Variants
  cardReveal: Variants
  checkPop: Variants
}

/** Чистая функция выбора пресетов: при prefers-reduced-motion остаётся только появление. */
export function resolveMotion(reduced: boolean): MotionPresets {
  if (reduced) {
    return {
      spring: { duration: 0 },
      springSnappy: { duration: 0 },
      springGentle: { duration: 0 },
      springBounce: { duration: 0 },
      flip: { duration: 0.2 },
      reduced: true,
      press: { whileTap: {} },
      pressIcon: { whileTap: {} },
      pressSoft: { whileTap: {} },
      screen: fade,
      sheet: fade,
      sheetCenter: fade,
      backdrop: fade,
      fade,
      stack: stackFade,
      bubbleUser: fade,
      bubbleAssistant: fade,
      chipPop: fade,
      stageSlide: fade,
      cardReveal: fade,
      checkPop: fade,
    }
  }
  return {
    spring,
    springSnappy,
    springGentle,
    springBounce,
    flip,
    reduced: false,
    press: { whileTap: { scale: pressScale } },
    pressIcon: { whileTap: { scale: pressIconScale } },
    pressSoft: { whileTap: { scale: pressSoftScale } },
    screen,
    sheet,
    sheetCenter,
    backdrop,
    fade,
    stack,
    bubbleUser,
    bubbleAssistant,
    chipPop,
    stageSlide,
    cardReveal,
    checkPop,
  }
}

/** Хук для компонентов: сам заменяет анимации плавным появлением при prefers-reduced-motion. */
export function useMotion(): MotionPresets {
  return resolveMotion(useReducedMotion() ?? false)
}
