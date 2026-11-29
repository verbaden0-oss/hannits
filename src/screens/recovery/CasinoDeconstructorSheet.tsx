import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  Binary,
  Check,
  Clock,
  Cpu,
  Eye,
  Film,
  Flame,
  Gift,
  LockOpen,
  RotateCcw,
  ScanEye,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  Tv,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  CASINO_BRIDGE_STEPS,
  CASINO_DRILLS,
  CASINO_TRAPS,
  CASINO_TRAP_CATEGORIES,
  REFRAME_BELIEFS,
  TAPE_STAGES,
  calculateDepositReality,
  casinoBridgeShieldPct,
  evaluateCasinoDrill,
  reframeProgress,
  toggleCasinoBridgeStep,
  toggleReframeBelief,
  type CasinoBridgeStepId,
  type CasinoTrapCategory,
  type CasinoTrapId,
  type ReframeBeliefId,
  type TapeStageId,
} from '../../engine/casinoDeconstructor'
import { ru } from '../../content/ru'
import {
  Button,
  Card,
  Chip,
  Icon,
  Segmented,
  Sheet,
  Slider,
  type SegmentedOption,
} from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { useTherapyStore } from '../../state/therapy'

export interface CasinoDeconstructorSheetProps {
  open: boolean
  onClose: () => void
  dailySpend: number | null
  currency: string
  onComplete: () => Promise<void>
}

type MethodTab = 'xray' | 'tape' | 'price' | 'practice'
type PracticeMode = 'simulator' | 'bridge' | 'reframe'

const METHOD_TABS: readonly SegmentedOption<MethodTab>[] = [
  { value: 'xray', label: ru.casino.tabs.xray },
  { value: 'tape', label: ru.casino.tabs.tape },
  { value: 'price', label: ru.casino.tabs.price },
  { value: 'practice', label: ru.casino.tabs.practice },
]

const PRACTICE_MODES: readonly SegmentedOption<PracticeMode>[] = [
  { value: 'simulator', label: ru.casino.practice.modes.simulator },
  { value: 'bridge', label: ru.casino.practice.modes.bridge },
  { value: 'reframe', label: ru.casino.practice.modes.reframe },
]

const CATEGORY_ORDER: readonly CasinoTrapCategory[] = ['algorithm', 'psychology', 'marketing']

const TRAP_ICONS: Record<CasinoTrapId, LucideIcon> = {
  nearMiss: Binary,
  rtpDrain: TrendingDown,
  chasingLosses: Flame,
  hotStreak: Sparkles,
  freebetBait: Gift,
  streamerFake: Tv,
}

const DEPOSIT_PRESETS = [1000, 3000, 5000, 15000, 30000] as const

/**
 * Полноэкранный интерактивный «Деконструктор казино»:
 * 4 вкладки (Рентген уловок, Плёнка времени, Цена депозита и Практика с 3 интерактивными упражнениями).
 */
export function CasinoDeconstructorSheet({
  open,
  onClose,
  dailySpend,
  currency,
  onComplete,
}: CasinoDeconstructorSheetProps) {
  const copy = ru.casino
  const m = useMotion()
  const [tab, setTab] = useState<MethodTab>('xray')
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('simulator')
  const [selectedTrap, setSelectedTrap] = useState<CasinoTrapId | null>(null)
  const [xrayMode, setXrayMode] = useState<'facade' | 'code'>('code')
  const [exposedTraps, setExposedTraps] = useState<CasinoTrapId[]>([])
  const [tapeStage, setTapeStage] = useState<TapeStageId>('bait')
  const defaultDeposit = dailySpend && dailySpend > 0
    ? Math.min(50000, Math.max(500, Math.round(dailySpend * 2)))
    : 5000
  const [depositAmount, setDepositAmount] = useState<number>(defaultDeposit)
  const [installedBeliefs, setInstalledBeliefs] = useState<ReframeBeliefId[]>([])

  // Состояние боевого симулятора (Упражнение 1)
  const [drillIndex, setDrillIndex] = useState(0)
  const [pickedTrap, setPickedTrap] = useState<CasinoTrapId | null>(null)
  const [pickedAction, setPickedAction] = useState<number | null>(null)
  const [defusedIds, setDefusedIds] = useState<string[]>([])

  // Состояние протокола «Стоп-кран 15 минут» (Упражнение 2)
  const [completedBridgeSteps, setCompletedBridgeSteps] = useState<CasinoBridgeStepId[]>([])

  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (open) return
    setTab('xray')
    setPracticeMode('simulator')
    setSelectedTrap(null)
    setXrayMode('code')
    setExposedTraps([])
    setTapeStage('bait')
    setDepositAmount(defaultDeposit)
    setInstalledBeliefs([])
    setDrillIndex(0)
    setPickedTrap(null)
    setPickedAction(null)
    setDefusedIds([])
    setCompletedBridgeSteps([])
    setSaving(false)
    setSaved(false)
  }, [open, defaultDeposit])

  const openTrap = (id: CasinoTrapId) => {
    haptic()
    setSelectedTrap(id)
    setXrayMode('code')
    setExposedTraps((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }

  const handleSaveSession = async () => {
    if (saving || saved) return
    haptic()
    setSaving(true)
    try {
      await onComplete()
      setSaved(true)
    } finally {
      setSaving(false)
    }
  }

  const stageIndex = TAPE_STAGES.indexOf(tapeStage)
  const currentStageCopy = copy.tapeStages[tapeStage]
  const depositBreakdown = calculateDepositReality(depositAmount, dailySpend)
  const beliefRatio = reframeProgress(installedBeliefs, REFRAME_BELIEFS.length)

  const currentDrillId = CASINO_DRILLS[drillIndex] ?? CASINO_DRILLS[0]
  const currentDrill = copy.drills[currentDrillId]
  const drillResult = evaluateCasinoDrill({
    expectedTrap: currentDrill.expectedTrap,
    pickedTrap,
    expectedActionIndex: currentDrill.correctActionIndex,
    pickedActionIndex: pickedAction,
  })
  const isDrillComplete = pickedTrap !== null && pickedAction !== null

  const selectDrillAction = (index: number) => {
    if (pickedAction !== null) return
    haptic()
    setPickedAction(index)
    if (
      pickedTrap === currentDrill.expectedTrap &&
      index === currentDrill.correctActionIndex &&
      !defusedIds.includes(currentDrillId)
    ) {
      setDefusedIds((prev) => [...prev, currentDrillId])
    } else if (pickedTrap !== currentDrill.expectedTrap || index !== currentDrill.correctActionIndex) {
      void useTherapyStore.getState().recordWeakSpot(currentDrill.expectedTrap)
    }
  }

  const nextDrillScenario = () => {
    haptic()
    if (drillIndex < CASINO_DRILLS.length - 1) {
      setDrillIndex((i) => i + 1)
    } else {
      setDrillIndex(0)
    }
    setPickedTrap(null)
    setPickedAction(null)
  }

  const shieldPct = casinoBridgeShieldPct(completedBridgeSteps, CASINO_BRIDGE_STEPS.length)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onBack={selectedTrap ? () => setSelectedTrap(null) : undefined}
      label={copy.sheetTitle}
      fullScreen
    >
      <div className="flex min-h-full flex-col gap-2 px-2 pb-4">
        <header className="flex flex-col gap-0.5 pt-1">
          <div className="flex items-center gap-1 text-ring-red-label">
            <Icon icon={ScanEye} size={20} />
            <span className="text-caption font-semibold uppercase tracking-wide">{copy.eyebrow}</span>
          </div>
          <h2 className="text-title font-bold">
            {selectedTrap ? copy.traps[selectedTrap].title : copy.sheetTitle}
          </h2>
          {!selectedTrap && (
            <p className="text-caption leading-relaxed text-label-secondary">{copy.subtitle}</p>
          )}
        </header>

        {!selectedTrap && (
          <Segmented
            label={copy.tabsLabel}
            options={METHOD_TABS}
            value={tab}
            onChange={(next) => {
              setTab(next)
            }}
          />
        )}

        {/* ВКЛАДКА 1: РЕНТГЕН УЛОВОК */}
        {tab === 'xray' && !selectedTrap && (
          <motion.div
            key="tab-xray"
            variants={m.stageSlide}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex flex-col gap-2"
          >
            <Card className="flex flex-col gap-1 border border-ring-red/20 bg-ring-red/5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-caption font-semibold uppercase tracking-wide text-ring-red-label">
                  {copy.xray.progressLabel(exposedTraps.length, CASINO_TRAPS.length)}
                </span>
                <span className="text-caption font-semibold tabular-nums text-label-secondary">
                  {Math.round((exposedTraps.length / CASINO_TRAPS.length) * 100)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-fill" aria-hidden="true">
                <motion.span
                  className="block h-full rounded-full bg-ring-red"
                  initial={false}
                  animate={{ width: `${(exposedTraps.length / CASINO_TRAPS.length) * 100}%` }}
                  transition={m.springGentle}
                />
              </div>
              <p className="mt-0.5 text-caption leading-relaxed text-label-secondary">{copy.xray.intro}</p>
            </Card>

            {CATEGORY_ORDER.map((category) => {
              const ids = CASINO_TRAP_CATEGORIES[category]
              return (
                <section key={category} className="flex flex-col gap-1" aria-label={copy.categories[category]}>
                  <h3 className="px-0.5 text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.categories[category]}
                  </h3>
                  <div className="grid grid-cols-2 gap-1">
                    {ids.map((id) => {
                      const item = copy.traps[id]
                      const isExposed = exposedTraps.includes(id)
                      const TrapIcon = TRAP_ICONS[id]
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => openTrap(id)}
                          className={[
                            'surface flex min-h-[var(--stride-tile-compact)] flex-col items-start justify-between rounded-tile p-1.5 text-left',
                            'transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
                            isExposed ? 'border border-ring-green/30 bg-ring-green/5' : 'bg-ring-red/5',
                          ].join(' ')}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span
                              className={[
                                'flex size-[var(--stride-list-icon)] items-center justify-center rounded-full',
                                isExposed
                                  ? 'bg-ring-green/15 text-ring-green-label'
                                  : 'bg-ring-red/15 text-ring-red-label',
                              ].join(' ')}
                            >
                              <Icon icon={isExposed ? Check : TrapIcon} size={19} />
                            </span>
                            {isExposed && (
                              <span className="rounded-full bg-ring-green/15 px-1 py-0.5 text-caption font-semibold text-ring-green-label">
                                {copy.xray.exposedBadge}
                              </span>
                            )}
                          </div>
                          <span className="mt-1 line-clamp-2 text-body font-semibold">{item.title}</span>
                          <span className="mt-0.5 line-clamp-2 text-caption text-label-secondary">
                            {item.baitThought}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </section>
              )
            })}

            <Button
              variant="secondary"
              onClick={() => {
                haptic()
                setPracticeMode('simulator')
                setTab('practice')
              }}
            >
              <Icon icon={Target} size={18} />
              {copy.xray.goToPracticeButton}
              <Icon icon={ArrowRight} size={17} />
            </Button>
          </motion.div>
        )}

        {/* ДЕТАЛЬНЫЙ РЕНТГЕН ВЫБРАННОЙ УЛОВКИ */}
        {selectedTrap && (
          <motion.div
            key={`trap-${selectedTrap}`}
            variants={m.stageSlide}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex flex-col gap-1.5"
          >
            <Card className="flex flex-col gap-1 border border-warning/30 bg-warning/5">
              <span className="text-caption font-semibold uppercase tracking-wide text-warning">
                {copy.xray.baitLabel}
              </span>
              <p className="text-body font-semibold leading-relaxed">{copy.traps[selectedTrap].baitThought}</p>
            </Card>

            <Segmented
              label={copy.sheetTitle}
              options={[
                { value: 'facade', label: copy.xray.viewFacade },
                { value: 'code', label: copy.xray.viewCode },
              ]}
              value={xrayMode}
              onChange={setXrayMode}
            />

            {xrayMode === 'facade' ? (
              <Card className="flex flex-col gap-1.5 border border-separator/40 bg-fill/30">
                <div className="flex items-center gap-1 text-label-secondary">
                  <Icon icon={Eye} size={18} />
                  <span className="text-caption font-semibold uppercase tracking-wide">
                    {copy.xray.facadeLabel}
                  </span>
                </div>
                <p className="text-body leading-relaxed">{copy.traps[selectedTrap].casinoFacade}</p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    haptic()
                    setXrayMode('code')
                  }}
                >
                  <Icon icon={Cpu} size={18} />
                  {copy.xray.exposeAction}
                </Button>
              </Card>
            ) : (
              <Card className="flex flex-col gap-1.5 border border-ring-red/30 bg-ring-red/5">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1 text-ring-red-label">
                    <Icon icon={Cpu} size={18} />
                    <span className="text-caption font-semibold uppercase tracking-wide">
                      {copy.xray.codeLabel}
                    </span>
                  </div>
                  <span className="rounded-full bg-ring-red/15 px-1.5 py-0.5 text-caption font-semibold text-ring-red-label">
                    {copy.traps[selectedTrap].statsBadge}
                  </span>
                </div>
                <p className="text-body leading-relaxed">{copy.traps[selectedTrap].codeReality}</p>
              </Card>
            )}

            <Card className="flex flex-col gap-1 border border-ring-green/30 bg-ring-green/5">
              <div className="flex items-center gap-1 text-ring-green-label">
                <Icon icon={ShieldCheck} size={18} />
                <span className="text-caption font-semibold uppercase tracking-wide">
                  {copy.xray.antidoteLabel}
                </span>
              </div>
              <p className="text-body font-semibold leading-relaxed">{copy.traps[selectedTrap].antidote}</p>
            </Card>

            <Button
              variant="secondary"
              onClick={() => {
                haptic()
                setSelectedTrap(null)
              }}
            >
              {ru.common.back}
            </Button>
          </motion.div>
        )}

        {/* ВКЛАДКА 2: ПЕРЕМОТКА ПЛЁНКИ ДО КОНЦА */}
        {tab === 'tape' && !selectedTrap && (
          <motion.div
            key={`tape-${tapeStage}`}
            variants={m.stageSlide}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex flex-col gap-1.5"
          >
            <p className="text-caption leading-relaxed text-label-secondary">{copy.tape.intro}</p>

            {/* Таймлайн из 4 точек */}
            <div
              role="group"
              aria-label={copy.tape.stageSelectorLabel}
              className="grid grid-cols-4 gap-1"
            >
              {TAPE_STAGES.map((stage, index) => {
                const active = stage === tapeStage
                const passed = index <= stageIndex
                return (
                  <button
                    key={stage}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      haptic()
                      setTapeStage(stage)
                    }}
                    className={[
                      'touch flex flex-col items-center justify-center gap-0.5 rounded-button border px-1 py-1 text-center transition-colors',
                      active
                        ? 'border-accent bg-accent/15 text-accent font-semibold'
                        : passed
                          ? 'border-separator/40 bg-card text-label'
                          : 'border-separator/20 bg-fill/40 text-label-secondary',
                    ].join(' ')}
                  >
                    <span className="text-caption font-bold tabular-nums">{index + 1}</span>
                    <span className="line-clamp-1 text-caption">{copy.tapeStages[stage].label}</span>
                  </button>
                )
              })}
            </div>

            {/* Главная карточка текущего кадра плёнки */}
            <Card
              className={[
                'flex flex-col gap-1.5 border',
                tapeStage === 'bait'
                  ? 'border-warning/30 bg-warning/5'
                  : tapeStage === 'hook'
                    ? 'border-ring-red/25 bg-ring-red/5'
                    : tapeStage === 'crash'
                      ? 'border-danger/35 bg-danger/10'
                      : 'border-ring-green/30 bg-ring-green/5',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 text-caption font-semibold uppercase tracking-wide text-label-secondary">
                  <Icon icon={Film} size={16} />
                  {currentStageCopy.timeBadge}
                </span>
                <span className="text-caption font-semibold tabular-nums text-label-secondary">
                  {stageIndex + 1} / {TAPE_STAGES.length}
                </span>
              </div>

              <h3 className="text-title font-bold">{currentStageCopy.headline}</h3>

              {/* Визуальный индикатор уровня иллюзии / контроля */}
              <div className="flex flex-col gap-0.5 rounded-button bg-card/80 p-1.5">
                <div className="flex items-center justify-between text-caption">
                  <span className="font-semibold text-label-secondary">{currentStageCopy.dopamineLabel}</span>
                  <span className="font-bold tabular-nums">{currentStageCopy.dopamineLevel}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-fill" aria-hidden="true">
                  <span
                    className={[
                      'block h-full rounded-full transition-all duration-300',
                      tapeStage === 'crash'
                        ? 'bg-danger'
                        : tapeStage === 'morning'
                          ? 'bg-ring-green'
                          : 'bg-warning',
                    ].join(' ')}
                    style={{ width: `${currentStageCopy.dopamineLevel}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <div className="rounded-button bg-card/70 p-1.5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.tape.bodyTitle}
                  </span>
                  <p className="mt-0.5 text-body leading-relaxed">{currentStageCopy.bodyState}</p>
                </div>

                <div className="rounded-button bg-card/70 p-1.5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.tape.walletTitle}
                  </span>
                  <p className="mt-0.5 text-body leading-relaxed">{currentStageCopy.walletState}</p>
                </div>

                <div className="rounded-button border border-separator/30 bg-card p-1.5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-accent">
                    {copy.tape.realityTitle}
                  </span>
                  <p className="mt-0.5 text-body font-semibold leading-relaxed">
                    {currentStageCopy.realityNote}
                  </p>
                </div>
              </div>

              {stageIndex < TAPE_STAGES.length - 1 ? (
                <Button
                  onClick={() => {
                    haptic()
                    setTapeStage(TAPE_STAGES[stageIndex + 1])
                  }}
                >
                  {copy.tape.nextStageButton}
                  <Icon icon={ArrowRight} size={17} />
                </Button>
              ) : (
                <div className="flex flex-col gap-1">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      haptic()
                      setPracticeMode('bridge')
                      setTab('practice')
                    }}
                  >
                    <Icon icon={ShieldAlert} size={17} />
                    {copy.tape.burnBridgeCta}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      haptic()
                      setTapeStage('bait')
                    }}
                  >
                    <Icon icon={RotateCcw} size={17} />
                    {copy.tape.resetTapeButton}
                  </Button>
                </div>
              )}
            </Card>
          </motion.div>
        )}

        {/* ВКЛАДКА 3: КАЛЬКУЛЯТОР ЦЕНЫ ДЕПОЗИТА */}
        {tab === 'price' && !selectedTrap && (
          <motion.div
            key="tab-price"
            variants={m.stageSlide}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex flex-col gap-1.5"
          >
            <p className="text-caption leading-relaxed text-label-secondary">{copy.price.intro}</p>

            <Card className="flex flex-col gap-1.5">
              <Slider
                label={copy.price.amountLabel}
                min={500}
                max={100000}
                step={500}
                value={depositAmount}
                valueText={`${depositAmount.toLocaleString('ru-RU')} ${currency}`}
                onChange={setDepositAmount}
              />
              <div className="flex flex-wrap gap-1" role="group" aria-label={copy.price.presetsLabel}>
                {DEPOSIT_PRESETS.map((preset) => (
                  <Chip
                    key={preset}
                    selected={depositAmount === preset}
                    onClick={() => {
                      haptic()
                      setDepositAmount(preset)
                    }}
                  >
                    {preset.toLocaleString('ru-RU')} {currency}
                  </Chip>
                ))}
              </div>
            </Card>

            {/* Две крупные визуальные плитки эквивалента жизни */}
            <div className="grid grid-cols-2 gap-1">
              <Card className="flex flex-col justify-between gap-1 border border-ring-red/25 bg-ring-red/5">
                <div className="flex items-center gap-1 text-ring-red-label">
                  <Icon icon={Clock} size={18} />
                  <span className="text-caption font-semibold uppercase tracking-wide">
                    {copy.price.hoursCardTitle}
                  </span>
                </div>
                <span className="text-title font-bold tabular-nums">
                  {copy.price.hoursValue(depositBreakdown.workHours)}
                </span>
                <span className="text-caption leading-snug text-label-secondary">
                  {copy.price.hoursCardSub(
                    depositBreakdown.workShifts,
                    depositBreakdown.hourlyRate,
                    currency,
                  )}
                </span>
              </Card>

              <Card className="flex flex-col justify-between gap-1 border border-warning/25 bg-warning/5">
                <div className="flex items-center gap-1 text-warning">
                  <Icon icon={Wallet} size={18} />
                  <span className="text-caption font-semibold uppercase tracking-wide">
                    {copy.price.cleanDaysCardTitle}
                  </span>
                </div>
                <span className="text-title font-bold tabular-nums">
                  {copy.price.daysValue(depositBreakdown.equivalentCleanDays)}
                </span>
                <span className="text-caption leading-snug text-label-secondary">
                  {copy.price.cleanDaysCardSub(depositBreakdown.equivalentCleanDays)}
                </span>
              </Card>
            </div>

            {/* Визуализация математического насоса RTP 95% */}
            <Card className="flex flex-col gap-1.5 border border-separator/40">
              <div className="flex items-center gap-1 text-ring-red-label">
                <Icon icon={TrendingDown} size={18} />
                <span className="text-caption font-semibold uppercase tracking-wide">
                  {copy.price.pumpTitle}
                </span>
              </div>
              <p className="text-caption leading-relaxed text-label-secondary">{copy.price.pumpHint}</p>

              {[
                {
                  label: copy.price.cycle5Label,
                  amount: depositBreakdown.balanceAfterSpins.cycles5,
                  color: 'bg-warning',
                },
                {
                  label: copy.price.cycle15Label,
                  amount: depositBreakdown.balanceAfterSpins.cycles15,
                  color: 'bg-ring-red',
                },
                {
                  label: copy.price.cycle40Label,
                  amount: depositBreakdown.balanceAfterSpins.cycles40,
                  color: 'bg-danger',
                },
              ].map((row) => {
                const pct =
                  depositBreakdown.depositAmount > 0
                    ? Math.round((row.amount / depositBreakdown.depositAmount) * 100)
                    : 0
                return (
                  <div key={row.label} className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between text-caption">
                      <span className="text-label-secondary">{row.label}</span>
                      <span className="font-semibold tabular-nums">
                        {row.amount.toLocaleString('ru-RU')} {currency} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-fill" aria-hidden="true">
                      <motion.span
                        className={`block h-full rounded-full ${row.color}`}
                        initial={false}
                        animate={{ width: `${pct}%` }}
                        transition={m.springGentle}
                      />
                    </div>
                  </div>
                )
              })}
            </Card>

            <Card className="flex flex-col gap-1 bg-fill/40">
              <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                {copy.price.realLifeTitle}
              </span>
              <ul className="flex flex-col gap-1">
                {copy.price.realLifeItems.map((item) => (
                  <li key={item} className="flex items-start gap-1 text-caption leading-relaxed">
                    <Icon icon={AlertTriangle} size={15} className="mt-0.5 shrink-0 text-warning" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </motion.div>
        )}

        {/* ВКЛАДКА 4: ПРАКТИКА И УПРАЖНЕНИЯ (3 РЕЖИМА) */}
        {tab === 'practice' && !selectedTrap && (
          <motion.div
            key={`tab-practice-${practiceMode}`}
            variants={m.stageSlide}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex flex-col gap-1.5"
          >
            <Segmented
              label={copy.practice.modesLabel}
              options={PRACTICE_MODES}
              value={practiceMode}
              onChange={setPracticeMode}
            />

            {/* УПРАЖНЕНИЕ 1: БОЕВОЙ СИМУЛЯТОР ПЕРЕХВАТА НАЖИВКИ */}
            {practiceMode === 'simulator' && (
              <div className="flex flex-col gap-1.5">
                <p className="text-caption leading-relaxed text-label-secondary">
                  {copy.practice.simulator.intro}
                </p>

                <div className="flex items-center justify-between gap-1">
                  <span className="text-caption font-semibold text-label-secondary">
                    {copy.practice.simulator.progress(
                      drillIndex + 1,
                      CASINO_DRILLS.length,
                      defusedIds.length,
                    )}
                  </span>
                  <div className="flex gap-0.5" aria-hidden="true">
                    {CASINO_DRILLS.map((id, idx) => (
                      <span
                        key={id}
                        className={[
                          'h-1.5 w-4 rounded-full',
                          defusedIds.includes(id)
                            ? 'bg-ring-green'
                            : idx === drillIndex
                              ? 'bg-accent'
                              : 'bg-fill',
                        ].join(' ')}
                      />
                    ))}
                  </div>
                </div>

                <Card className="flex flex-col gap-1 border border-ring-red/25 bg-ring-red/5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-ring-red-label">
                    {currentDrill.title}
                  </span>
                  <p className="text-body leading-snug">{currentDrill.situation}</p>
                  <div className="mt-0.5 rounded-button bg-card/85 p-1.5">
                    <span className="text-caption font-semibold uppercase tracking-wide text-warning">
                      {copy.practice.simulator.voiceLabel}
                    </span>
                    <p className="mt-0.5 text-body font-semibold italic leading-snug">
                      {currentDrill.innerVoice}
                    </p>
                  </div>
                </Card>

                {/* Шаг 1: Распознать уловку */}
                <Card className="flex flex-col gap-1">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.practice.simulator.step1Title}
                  </span>
                  <div className="flex flex-col gap-1">
                    {currentDrill.trapOptions.map((trapId) => {
                      const picked = pickedTrap === trapId
                      const isCorrectOption = pickedTrap !== null && trapId === currentDrill.expectedTrap
                      const isWrongPicked = picked && trapId !== currentDrill.expectedTrap
                      return (
                        <button
                          key={trapId}
                          type="button"
                          disabled={pickedTrap !== null}
                          aria-pressed={picked}
                          onClick={() => {
                            if (pickedTrap !== null) return
                            haptic()
                            setPickedTrap(trapId)
                          }}
                          className={[
                            'touch flex min-h-[var(--stride-touch)] items-center justify-between gap-1 rounded-button border px-1.5 py-1 text-left text-body font-medium transition-colors',
                            isCorrectOption
                              ? 'border-ring-green bg-ring-green/10 text-ring-green-label'
                              : isWrongPicked
                                ? 'border-warning bg-warning/10 text-warning'
                                : 'border-separator/40 bg-background',
                          ].join(' ')}
                        >
                          <span>{copy.traps[trapId].title}</span>
                          {isCorrectOption && <Icon icon={Check} size={18} />}
                        </button>
                      )
                    })}
                  </div>
                </Card>

                {/* Шаг 2: Выбрать антидот-действие */}
                {pickedTrap !== null && (
                  <Card className="flex flex-col gap-1">
                    <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                      {copy.practice.simulator.step2Title}
                    </span>
                    <div className="flex flex-col gap-1">
                      {currentDrill.actions.map((actionText, idx) => {
                        const picked = pickedAction === idx
                        const isCorrectOption =
                          pickedAction !== null && idx === currentDrill.correctActionIndex
                        const isWrongPicked = picked && idx !== currentDrill.correctActionIndex
                        return (
                          <button
                            key={actionText}
                            type="button"
                            disabled={pickedAction !== null}
                            aria-pressed={picked}
                            onClick={() => selectDrillAction(idx)}
                            className={[
                              'touch flex min-h-[var(--stride-touch)] items-center justify-between gap-1 rounded-button border px-1.5 py-1 text-left text-caption font-medium leading-snug transition-colors',
                              isCorrectOption
                                ? 'border-ring-green bg-ring-green/10 text-ring-green-label font-semibold'
                                : isWrongPicked
                                  ? 'border-warning bg-warning/10 text-warning'
                                  : 'border-separator/40 bg-background',
                            ].join(' ')}
                          >
                            <span>{actionText}</span>
                            {isCorrectOption && <Icon icon={Check} size={18} className="shrink-0" />}
                          </button>
                        )
                      })}
                    </div>
                  </Card>
                )}

                {/* Разбор после обоих ответов */}
                {isDrillComplete && (
                  <Card
                    role="status"
                    aria-live="polite"
                    className={[
                      'flex flex-col gap-1 border',
                      drillResult.fullyDefused
                        ? 'border-ring-green/35 bg-ring-green/5'
                        : 'border-warning/35 bg-warning/5',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={[
                          'text-caption font-semibold uppercase tracking-wide',
                          drillResult.fullyDefused ? 'text-ring-green-label' : 'text-warning',
                        ].join(' ')}
                      >
                        {drillResult.fullyDefused
                          ? copy.practice.simulator.fullyDefusedBadge
                          : copy.practice.simulator.partialBadge}
                      </span>
                    </div>
                    <span className="text-caption font-semibold text-label-secondary">
                      {copy.practice.simulator.debriefTitle}
                    </span>
                    <p className="text-body leading-relaxed">{currentDrill.debrief}</p>

                    <Button variant="secondary" onClick={nextDrillScenario}>
                      {drillIndex < CASINO_DRILLS.length - 1
                        ? copy.practice.simulator.nextScenario
                        : copy.practice.simulator.restartSimulator}
                      <Icon icon={ArrowRight} size={17} />
                    </Button>
                  </Card>
                )}
              </div>
            )}

            {/* УПРАЖНЕНИЕ 2: ПРОТОКОЛ «СТОП-КРАН НА 15 МИНУТ» */}
            {practiceMode === 'bridge' && (
              <div className="flex flex-col gap-1.5">
                <Card className="flex flex-col gap-1 border border-accent/25 bg-accent/5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-caption font-semibold uppercase tracking-wide text-accent">
                      {copy.practice.bridge.shieldLabel(shieldPct)}
                    </span>
                    <span className="text-caption font-bold tabular-nums text-accent">{shieldPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-fill" aria-hidden="true">
                    <span
                      className="block h-full rounded-full bg-ring-green transition-all duration-300"
                      style={{ width: `${shieldPct}%` }}
                    />
                  </div>
                  <p className="mt-0.5 text-caption leading-relaxed text-label-secondary">
                    {copy.practice.bridge.intro}
                  </p>
                </Card>

                {CASINO_BRIDGE_STEPS.map((stepId, index) => {
                  const item = copy.bridgeSteps[stepId]
                  const done = completedBridgeSteps.includes(stepId)
                  return (
                    <button
                      key={stepId}
                      type="button"
                      aria-pressed={done}
                      onClick={() => {
                        haptic()
                        setCompletedBridgeSteps((prev) => toggleCasinoBridgeStep(prev, stepId))
                      }}
                      className={[
                        'surface flex flex-col gap-1 rounded-card border p-1.5 text-left transition-colors',
                        done
                          ? 'border-ring-green/40 bg-ring-green/5'
                          : 'border-separator/40 bg-card',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <span
                            className={[
                              'flex size-6 items-center justify-center rounded-full text-caption font-bold',
                              done
                                ? 'bg-ring-green text-on-accent'
                                : 'bg-fill text-label-secondary',
                            ].join(' ')}
                          >
                            {done ? <Icon icon={Check} size={15} /> : index + 1}
                          </span>
                          <span className="text-body font-semibold">{item.title}</span>
                        </div>
                        {done && (
                          <span className="rounded-full bg-ring-green/15 px-1.5 py-0.5 text-caption font-semibold text-ring-green-label">
                            {item.actionBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-caption leading-relaxed text-label-secondary">
                        {item.subtitle}
                      </p>
                    </button>
                  )
                })}

                {shieldPct === 100 && (
                  <Card
                    role="status"
                    aria-live="polite"
                    className="flex flex-col gap-1 border border-ring-green/40 bg-ring-green/10"
                  >
                    <div className="flex items-center gap-1 text-ring-green-label">
                      <Icon icon={ShieldCheck} size={18} />
                      <span className="text-body font-bold">
                        {copy.practice.bridge.shieldCompleteTitle}
                      </span>
                    </div>
                    <p className="text-caption leading-relaxed">
                      {copy.practice.bridge.shieldCompleteBody}
                    </p>
                  </Card>
                )}
              </div>
            )}

            {/* УПРАЖНЕНИЕ 3: ПЕРЕПРОШИВКА УБЕЖДЕНИЙ (МЕТОД АЛЛЕНА КАРРА / КПТ) */}
            {practiceMode === 'reframe' && (
              <div className="flex flex-col gap-1.5">
                <Card className="flex flex-col gap-1 border border-ring-green/25 bg-ring-green/5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-caption font-semibold uppercase tracking-wide text-ring-green-label">
                      {copy.reframe.progressLabel(installedBeliefs.length, REFRAME_BELIEFS.length)}
                    </span>
                    <span className="text-caption font-semibold tabular-nums text-label-secondary">
                      {Math.round(beliefRatio * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-fill" aria-hidden="true">
                    <span
                      className="block h-full rounded-full bg-ring-green transition-all duration-300"
                      style={{ width: `${beliefRatio * 100}%` }}
                    />
                  </div>
                  <p className="mt-0.5 text-caption leading-relaxed text-label-secondary">{copy.reframe.intro}</p>
                </Card>

                {REFRAME_BELIEFS.map((id) => {
                  const item = copy.beliefs[id]
                  const installed = installedBeliefs.includes(id)
                  return (
                    <Card
                      key={id}
                      className={[
                        'flex flex-col gap-1.5 border transition-colors',
                        installed
                          ? 'border-ring-green/35 bg-ring-green/5'
                          : 'border-separator/40 bg-card',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-caption font-semibold uppercase tracking-wide text-warning">
                          {copy.reframe.mythBadge}
                        </span>
                        {installed && (
                          <span className="flex items-center gap-0.5 rounded-full bg-ring-green/15 px-1.5 py-0.5 text-caption font-semibold text-ring-green-label">
                            <Icon icon={Check} size={14} />
                            {copy.reframe.installedBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-caption italic text-label-secondary line-through">{item.oldMyth}</p>

                      <div className="rounded-button bg-card/80 p-1.5">
                        <span className="text-caption font-semibold uppercase tracking-wide text-ring-green-label">
                          {copy.reframe.truthBadge}
                        </span>
                        <p className="mt-0.5 text-body font-bold leading-snug">{item.realityInstall}</p>
                        <p className="mt-1 text-caption leading-relaxed text-label-secondary">
                          {item.explanation}
                        </p>
                      </div>

                      <button
                        type="button"
                        aria-pressed={installed}
                        onClick={() => {
                          haptic()
                          setInstalledBeliefs((prev) => toggleReframeBelief(prev, id))
                        }}
                        className={[
                          'touch flex min-h-[var(--stride-touch)] items-center justify-center gap-1 rounded-button border px-2 py-1 text-body font-semibold transition-colors',
                          installed
                            ? 'border-ring-green bg-ring-green text-on-accent'
                            : 'border-accent/30 bg-accent/10 text-accent',
                        ].join(' ')}
                      >
                        <Icon icon={installed ? Check : LockOpen} size={18} />
                        <span>{installed ? copy.reframe.installedBadge : item.affirmButton}</span>
                      </button>
                    </Card>
                  )
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* ОБЩИЙ ФУТЕР ФИКСАЦИИ СЕССИИ В ИСТОРИИ ОПОРЫ */}
        {!selectedTrap && (
          <div className="mt-auto pt-1">
            <Button
              onClick={handleSaveSession}
              disabled={saving || saved}
              className="w-full"
            >
              <Icon icon={saved ? Check : ShieldCheck} size={18} />
              {saving
                ? copy.footer.savingButton
                : saved
                  ? copy.footer.sessionSavedButton
                  : copy.footer.saveSessionButton}
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  )
}
