/**
 * Чистый движок «Деконструктор казино» (Анти-иллюзия):
 * 1. Рентген уловок (сдирание маркетинговой витрины казино до голого кода и вероятностей).
 * 2. Перемотка плёнки (+5 минут, +15 минут, +2 часа, завтра утром).
 * 3. Калькулятор реальной цены депозита (часы жизни, дни свободы, математическая комиссия).
 * 4. Перепрошивка убеждений (метод Аллена Карра / КПТ — разоблачение мифов без самообмана).
 * 5. Боевой симулятор «Перехват наживки» (2-шаговые упражнения: распознать уловку + выбрать антидот).
 * 6. Протокол «Стоп-кран на 15 минут» (4 физических барьера сжигания моста к депозиту).
 *
 * Никаких импортов из React, DOM, Dexie или state; без Date.now() и Math.random().
 */

export const CASINO_TRAPS = [
  'nearMiss',
  'chasingLosses',
  'rtpDrain',
  'freebetBait',
  'hotStreak',
  'streamerFake',
] as const

export type CasinoTrapId = (typeof CASINO_TRAPS)[number]

export type CasinoTrapCategory = 'algorithm' | 'psychology' | 'marketing'

export const CASINO_TRAP_CATEGORIES: Record<CasinoTrapCategory, readonly CasinoTrapId[]> = {
  algorithm: ['nearMiss', 'rtpDrain'],
  psychology: ['chasingLosses', 'hotStreak'],
  marketing: ['freebetBait', 'streamerFake'],
}

export function isCasinoTrapId(value: unknown): value is CasinoTrapId {
  return typeof value === 'string' && (CASINO_TRAPS as readonly string[]).includes(value)
}

export const TAPE_STAGES = ['bait', 'hook', 'crash', 'morning'] as const
export type TapeStageId = (typeof TAPE_STAGES)[number]

export interface DepositRealityBreakdown {
  /** Сумма, которую пользователь хотел внести (неотрицательное целое). */
  depositAmount: number
  /** Оценочная почасовая ставка труда (на основе дневного расхода или дефолтной смены 8 ч). */
  hourlyRate: number
  /** Сколько часов реальной работы нужно отдать за этот депозит (с точностью до 0.1). */
  workHours: number
  /** Сколько полных рабочих смен по 8 часов уйдёт на отработку этой суммы. */
  workShifts: number
  /** Сколько «чистых дней» по среднему дневному расходу перекрывает эта сумма. */
  equivalentCleanDays: number
  /**
   * Сколько останется от депозита после N циклов оборота (вейджер/перекрутка) при RTP 95%:
   * показывает, как математический насос съедает баланс при продолжении игры.
   */
  balanceAfterSpins: {
    cycles5: number
    cycles15: number
    cycles40: number
  }
}

/**
 * Рассчитывает реальную цену депозита в часах жизни и показывает работу математического насоса (RTP 95%).
 * Чистая детерминированная функция.
 */
export function calculateDepositReality(
  rawAmount: number,
  dailySpend: number | null,
): DepositRealityBreakdown {
  const depositAmount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount) : 0
  const referenceDaily =
    dailySpend !== null && Number.isFinite(dailySpend) && dailySpend > 0
      ? dailySpend
      : 2400
  const hourlyRate = Math.max(1, Math.round(referenceDaily / 8))
  const workHours = depositAmount > 0 ? Math.round((depositAmount / hourlyRate) * 10) / 10 : 0
  const workShifts = depositAmount > 0 ? Math.round((workHours / 8) * 10) / 10 : 0
  const equivalentCleanDays =
    depositAmount > 0 ? Math.round((depositAmount / referenceDaily) * 10) / 10 : 0

  const houseRetention = 0.95
  const afterCycles = (cycles: number) =>
    depositAmount > 0 ? Math.max(0, Math.round(depositAmount * Math.pow(houseRetention, cycles))) : 0

  return {
    depositAmount,
    hourlyRate,
    workHours,
    workShifts,
    equivalentCleanDays,
    balanceAfterSpins: {
      cycles5: afterCycles(5),
      cycles15: afterCycles(15),
      cycles40: afterCycles(40),
    },
  }
}

export const REFRAME_BELIEFS = [
  'noWinOnlyLoan',
  'nothingDeprived',
  'urgeIsDecay',
  'sunkCostTrap',
  'firstBetLose',
] as const

export type ReframeBeliefId = (typeof REFRAME_BELIEFS)[number]

export function isReframeBeliefId(value: unknown): value is ReframeBeliefId {
  return typeof value === 'string' && (REFRAME_BELIEFS as readonly string[]).includes(value)
}

/** Переключает установку в списке разобранных (чистая функция). */
export function toggleReframeBelief(
  completed: readonly ReframeBeliefId[],
  id: ReframeBeliefId,
): ReframeBeliefId[] {
  return completed.includes(id)
    ? completed.filter((item) => item !== id)
    : [...completed, id]
}

/** Прогресс перепрошивки убеждений от 0 до 1. */
export function reframeProgress(
  completed: readonly ReframeBeliefId[],
  total: number = REFRAME_BELIEFS.length,
): number {
  if (total <= 0) return 0
  const unique = new Set(completed.filter(isReframeBeliefId)).size
  return Math.min(1, Math.max(0, unique / total))
}

export const CASINO_DRILLS = [
  'paydayChase',
  'vipFreebetPush',
  'twoScattersBait',
  'coldSlotMyth',
  'rememberBigWin',
  'streamerClip',
] as const

export type CasinoDrillId = (typeof CASINO_DRILLS)[number]

export function isCasinoDrillId(value: unknown): value is CasinoDrillId {
  return typeof value === 'string' && (CASINO_DRILLS as readonly string[]).includes(value)
}

export interface CasinoDrillResult {
  trapCorrect: boolean
  actionCorrect: boolean
  fullyDefused: boolean
}

/** Проверяет 2-шаговый ответ в симуляторе перехвата наживки. */
export function evaluateCasinoDrill(params: {
  expectedTrap: CasinoTrapId
  pickedTrap: CasinoTrapId | null
  expectedActionIndex: number
  pickedActionIndex: number | null
}): CasinoDrillResult {
  const trapCorrect = params.pickedTrap !== null && params.pickedTrap === params.expectedTrap
  const actionCorrect =
    params.pickedActionIndex !== null && params.pickedActionIndex === params.expectedActionIndex
  return {
    trapCorrect,
    actionCorrect,
    fullyDefused: trapCorrect && actionCorrect,
  }
}

export const CASINO_BRIDGE_STEPS = [
  'freezeMoney',
  'killAccess',
  'bodyShock',
  'morningAnchor',
] as const

export type CasinoBridgeStepId = (typeof CASINO_BRIDGE_STEPS)[number]

export function isCasinoBridgeStepId(value: unknown): value is CasinoBridgeStepId {
  return typeof value === 'string' && (CASINO_BRIDGE_STEPS as readonly string[]).includes(value)
}

/** Переключает шаг в 15-минутном протоколе сжигания моста к депозиту. */
export function toggleCasinoBridgeStep(
  completed: readonly CasinoBridgeStepId[],
  id: CasinoBridgeStepId,
): CasinoBridgeStepId[] {
  return completed.includes(id)
    ? completed.filter((item) => item !== id)
    : [...completed, id]
}

/** Процент готовности щита анти-тяги (0..100). */
export function casinoBridgeShieldPct(
  completed: readonly CasinoBridgeStepId[],
  total: number = CASINO_BRIDGE_STEPS.length,
): number {
  if (total <= 0) return 0
  const unique = new Set(completed.filter(isCasinoBridgeStepId)).size
  return Math.min(100, Math.max(0, Math.round((unique / total) * 100)))
}

export interface RngBatchResult {
  wins: number
  losses: number
  netUnits: number
  samples: number[]
}

/**
 * Чистая 100-спиновая симуляция по Ладусёру: показывает независимость спинов
 * и математический слив на дистанции при заданном RTP (например 95%).
 */
export function simulateRngBatch(rng: () => number, rtpPct = 95, spins = 100): RngBatchResult {
  const safeRtp = Math.max(70, Math.min(98, rtpPct)) / 100
  const winProb = safeRtp * 0.35
  const winPayout = safeRtp / winProb
  let balance = 0
  let wins = 0
  let losses = 0
  const samples: number[] = []
  for (let i = 0; i < spins; i++) {
    const won = rng() < winProb
    if (won) {
      wins += 1
      balance += winPayout - 1
    } else {
      losses += 1
      balance -= 1
    }
    if ((i + 1) % 10 === 0) {
      samples.push(Math.round(balance * 10) / 10)
    }
  }
  return { wins, losses, netUnits: Math.round(balance), samples }
}
