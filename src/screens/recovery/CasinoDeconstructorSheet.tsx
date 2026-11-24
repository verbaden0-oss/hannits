import { useEffect, useState } from 'react'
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
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Tv,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  CASINO_TRAPS,
  CASINO_TRAP_CATEGORIES,
  REFRAME_BELIEFS,
  TAPE_STAGES,
  calculateDepositReality,
  reframeProgress,
  toggleReframeBelief,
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

export interface CasinoDeconstructorSheetProps {
  open: boolean
  onClose: () => void
  dailySpend: number | null
  currency: string
  onComplete: () => Promise<void>
}

type MethodTab = 'xray' | 'tape' | 'price' | 'reframe'

const METHOD_TABS: readonly SegmentedOption<MethodTab>[] = [
  { value: 'xray', label: ru.casino.tabs.xray },
  { value: 'tape', label: ru.casino.tabs.tape },
  { value: 'price', label: ru.casino.tabs.price },
  { value: 'reframe', label: ru.casino.tabs.reframe },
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
 * 4 метода снятия гипноза азарта в единой навигации с визуализацией кода, плёнки времени и цены депозита.
 */
export function CasinoDeconstructorSheet({
  open,
  onClose,
  dailySpend,
  currency,
  onComplete,
}: CasinoDeconstructorSheetProps) {
  const copy = ru.casino
  const [tab, setTab] = useState<MethodTab>('xray')
  const [selectedTrap, setSelectedTrap] = useState<CasinoTrapId | null>(null)
  const [xrayMode, setXrayMode] = useState<'facade' | 'code'>('code')
  const [exposedTraps, setExposedTraps] = useState<CasinoTrapId[]>([])
  const [tapeStage, setTapeStage] = useState<TapeStageId>('bait')
  const [depositAmount, setDepositAmount] = useState<number>(() =>
    dailySpend && dailySpend > 0 ? Math.min(50000, Math.max(500, Math.round(dailySpend * 2))) : 5000,
  )
  const [installedBeliefs, setInstalledBeliefs] = useState<ReframeBeliefId[]>([])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (open) return
    setTab('xray')
    setSelectedTrap(null)
    setXrayMode('code')
    setTapeStage('bait')
    setSaving(false)
    setSaved(false)
  }, [open])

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
          <div className="flex flex-col gap-2">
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
                <span
                  className="block h-full rounded-full bg-ring-red transition-all duration-300"
                  style={{ width: `${(exposedTraps.length / CASINO_TRAPS.length) * 100}%` }}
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
          </div>
        )}

        {/* ДЕТАЛЬНЫЙ РЕНТГЕН ВЫБРАННОЙ УЛОВКИ */}
        {selectedTrap && (
          <div className="flex flex-col gap-1.5">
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
          </div>
        )}

        {/* ВКЛАДКА 2: ПЕРЕМОТКА ПЛЁНКИ ДО КОНЦА */}
        {tab === 'tape' && !selectedTrap && (
          <div className="flex flex-col gap-1.5">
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
              )}
            </Card>
          </div>
        )}

        {/* ВКЛАДКА 3: КАЛЬКУЛЯТОР ЦЕНЫ ДЕПОЗИТА */}
        {tab === 'price' && !selectedTrap && (
          <div className="flex flex-col gap-1.5">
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
                  {depositBreakdown.workHours.toLocaleString('ru-RU')} ч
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
                  {depositBreakdown.equivalentCleanDays.toLocaleString('ru-RU')} дн.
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
                      <span
                        className={`block h-full rounded-full ${row.color} transition-all duration-300`}
                        style={{ width: `${pct}%` }}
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
          </div>
        )}

        {/* ВКЛАДКА 4: ПЕРЕПРОШИВКА УБЕЖДЕНИЙ (МЕТОД АЛЛЕНА КАРРА / КПТ) */}
        {tab === 'reframe' && !selectedTrap && (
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
