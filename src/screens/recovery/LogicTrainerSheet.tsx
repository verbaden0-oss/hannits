import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Equal,
  FlaskConical,
  GitBranch,
  Lightbulb,
  Network,
  RotateCcw,
  Scale,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Slash,
  Split,
  type LucideIcon,
} from 'lucide-react'
import {
  LOGIC_CONCEPTS,
  LOGIC_CONCEPT_CATEGORIES,
  LOGIC_DEDUCTION_CASES,
  LOGIC_FALLACY_DRILLS,
  LOGIC_RAZOR_ITEMS,
  LOGIC_SCHEMAS,
  LOGIC_STATEMENT_KINDS,
  appendUniqueSolved,
  conceptStudyProgress,
  evaluateDeductionCase,
  evaluateFallacyDrill,
  evaluateRazorItem,
  markConceptStudied,
  type LogicConceptCategory,
  type LogicConceptId,
  type LogicDeductionCaseId,
  type LogicFallacyDrillId,
  type LogicFallacyTypeId,
  type LogicRazorItemId,
  type LogicSchemaId,
  type LogicStatementKind,
} from '../../engine/logicTrainer'
import { ru } from '../../content/ru'
import { Button, Card, Chip, Icon, Segmented, Sheet } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'

export interface LogicTrainerSheetProps {
  open: boolean
  onClose: () => void
  onComplete: () => Promise<void>
}

type MainTab = 'theory' | 'schemas' | 'practice'
type PracticeMode = 'deduction' | 'fallacy' | 'razor'
type SchemaViewMode = 'valid' | 'invalid'

const CONCEPT_ICONS: Record<LogicConceptId, LucideIcon> = {
  identity: Equal,
  nonContradiction: Slash,
  excludedMiddle: Split,
  sufficientReason: SearchCheck,
  deductionVsInduction: Network,
  conditions: GitBranch,
  falsifiability: FlaskConical,
  causalityVsCorrelation: Compass,
}

const CATEGORY_ORDER: readonly LogicConceptCategory[] = ['laws', 'inference', 'verification']

const CATEGORY_STYLES: Record<LogicConceptCategory, { tile: string; icon: string }> = {
  laws: { tile: 'bg-accent/5', icon: 'bg-accent/15 text-accent' },
  inference: { tile: 'bg-ring-green/5', icon: 'bg-ring-green/15 text-ring-green-label' },
  verification: { tile: 'bg-ring-blue/5', icon: 'bg-ring-blue/15 text-ring-blue-label' },
}

const MAIN_TABS: readonly { value: MainTab; label: string }[] = [
  { value: 'theory', label: ru.logic.tabs.theory },
  { value: 'schemas', label: ru.logic.tabs.schemas },
  { value: 'practice', label: ru.logic.tabs.practice },
]

const PRACTICE_MODES: readonly { value: PracticeMode; label: string }[] = [
  { value: 'deduction', label: ru.logic.practice.modes.deduction },
  { value: 'fallacy', label: ru.logic.practice.modes.fallacy },
  { value: 'razor', label: ru.logic.practice.modes.razor },
]

const SCHEMA_MODES: readonly { value: SchemaViewMode; label: string }[] = [
  { value: 'valid', label: ru.logic.schemas.modeValid },
  { value: 'invalid', label: ru.logic.schemas.modeInvalid },
]

/**
 * Полноэкранный модуль «Логика · Основы и практика» во вкладке «Опора»:
 * 1) Теория (8 базовых законов и принципов логики),
 * 2) Схемы (сравнение строгой формы вывода и формальной ошибки-двойника),
 * 3) Практика (3 интерактивных тренажёра: Дедуктивный вывод, Анатомия софизма, Логический скальпель).
 */
export function LogicTrainerSheet({ open, onClose, onComplete }: LogicTrainerSheetProps) {
  const copy = ru.logic
  const m = useMotion()

  const [tab, setTab] = useState<MainTab>('theory')
  const [selectedConcept, setSelectedConcept] = useState<LogicConceptId | null>(null)
  const [studiedConcepts, setStudiedConcepts] = useState<LogicConceptId[]>([])

  // Схемы вывода
  const [activeSchema, setActiveSchema] = useState<LogicSchemaId>('modusPonens')
  const [schemaMode, setSchemaMode] = useState<SchemaViewMode>('valid')

  // Режимы практики
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('deduction')

  // Режим 1: Дедукция и силлогизмы
  const [deductionIndex, setDeductionIndex] = useState(0)
  const [pickedDeduction, setPickedDeduction] = useState<number | null>(null)
  const [solvedDeductions, setSolvedDeductions] = useState<LogicDeductionCaseId[]>([])

  // Режим 2: Анатомия софизма (2 шага)
  const [fallacyIndex, setFallacyIndex] = useState(0)
  const [pickedFallacy, setPickedFallacy] = useState<LogicFallacyTypeId | null>(null)
  const [pickedCounter, setPickedCounter] = useState<number | null>(null)
  const [solvedFallacies, setSolvedFallacies] = useState<LogicFallacyDrillId[]>([])

  // Режим 3: Логический скальпель (Факт / Гипотеза / Оценка)
  const [razorIndex, setRazorIndex] = useState(0)
  const [pickedRazorKind, setPickedRazorKind] = useState<LogicStatementKind | null>(null)
  const [solvedRazors, setSolvedRazors] = useState<LogicRazorItemId[]>([])

  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (open) return
    setTab('theory')
    setSelectedConcept(null)
    setStudiedConcepts([])
    setActiveSchema('modusPonens')
    setSchemaMode('valid')
    setPracticeMode('deduction')
    setDeductionIndex(0)
    setPickedDeduction(null)
    setSolvedDeductions([])
    setFallacyIndex(0)
    setPickedFallacy(null)
    setPickedCounter(null)
    setSolvedFallacies([])
    setRazorIndex(0)
    setPickedRazorKind(null)
    setSolvedRazors([])
    setSaving(false)
    setSaved(false)
  }, [open])

  const openConcept = (id: LogicConceptId) => {
    haptic()
    setSelectedConcept(id)
    setStudiedConcepts((prev) => markConceptStudied(prev, id))
  }

  const handleSaveSession = async () => {
    if (saving || saved) return
    haptic()
    setSaving(true)
    try {
      await onComplete()
      haptic(HAPTIC_SUCCESS)
      setSaved(true)
    } finally {
      setSaving(false)
    }
  }

  const theoryRatio = conceptStudyProgress(studiedConcepts, LOGIC_CONCEPTS.length)
  const currentSchema = copy.schemaCatalog[activeSchema]
  const currentSchemaSide = schemaMode === 'valid' ? currentSchema.valid : currentSchema.invalid

  // Данные текущего упражнения 1 (Дедукция)
  const currentDeductionId = LOGIC_DEDUCTION_CASES[deductionIndex] ?? LOGIC_DEDUCTION_CASES[0]
  const currentDeduction = copy.deductionCases[currentDeductionId]
  const deductionEval = evaluateDeductionCase({
    expectedIndex: currentDeduction.correctIndex,
    pickedIndex: pickedDeduction,
  })

  const selectDeductionOption = (index: number) => {
    if (pickedDeduction !== null) return
    haptic()
    setPickedDeduction(index)
    if (index === currentDeduction.correctIndex) {
      setSolvedDeductions((prev) => appendUniqueSolved(prev, currentDeductionId))
    }
  }

  const nextDeduction = () => {
    haptic()
    if (deductionIndex < LOGIC_DEDUCTION_CASES.length - 1) {
      setDeductionIndex((i) => i + 1)
    } else {
      setDeductionIndex(0)
    }
    setPickedDeduction(null)
  }

  // Данные текущего упражнения 2 (Софизмы)
  const currentFallacyId = LOGIC_FALLACY_DRILLS[fallacyIndex] ?? LOGIC_FALLACY_DRILLS[0]
  const currentFallacyDrill = copy.fallacyDrills[currentFallacyId]
  const fallacyEval = evaluateFallacyDrill({
    expectedFallacy: currentFallacyDrill.expectedFallacy,
    pickedFallacy,
    expectedCounterIndex: currentFallacyDrill.correctCounterIndex,
    pickedCounterIndex: pickedCounter,
  })
  const isFallacyDone = pickedFallacy !== null && pickedCounter !== null

  const selectFallacyCounter = (index: number) => {
    if (pickedCounter !== null) return
    haptic()
    setPickedCounter(index)
    if (
      pickedFallacy === currentFallacyDrill.expectedFallacy &&
      index === currentFallacyDrill.correctCounterIndex
    ) {
      setSolvedFallacies((prev) => appendUniqueSolved(prev, currentFallacyId))
    }
  }

  const nextFallacy = () => {
    haptic()
    if (fallacyIndex < LOGIC_FALLACY_DRILLS.length - 1) {
      setFallacyIndex((i) => i + 1)
    } else {
      setFallacyIndex(0)
    }
    setPickedFallacy(null)
    setPickedCounter(null)
  }

  // Данные текущего упражнения 3 (Логический скальпель)
  const currentRazorId = LOGIC_RAZOR_ITEMS[razorIndex] ?? LOGIC_RAZOR_ITEMS[0]
  const currentRazor = copy.razorItems[currentRazorId]
  const razorEval = evaluateRazorItem({
    expectedKind: currentRazor.expectedKind,
    pickedKind: pickedRazorKind,
  })

  const selectRazorKind = (kind: LogicStatementKind) => {
    if (pickedRazorKind !== null) return
    haptic()
    setPickedRazorKind(kind)
    if (kind === currentRazor.expectedKind) {
      setSolvedRazors((prev) => appendUniqueSolved(prev, currentRazorId))
    }
  }

  const nextRazor = () => {
    haptic()
    if (razorIndex < LOGIC_RAZOR_ITEMS.length - 1) {
      setRazorIndex((i) => i + 1)
    } else {
      setRazorIndex(0)
    }
    setPickedRazorKind(null)
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onBack={selectedConcept ? () => setSelectedConcept(null) : undefined}
      label={copy.sheetTitle}
      fullScreen
    >
      <div className="flex min-h-full flex-col gap-2 px-2 pb-4">
        <header className="flex flex-col gap-0.5 pt-1">
          <div className="flex items-center gap-1 text-ring-green-label">
            <Icon icon={Scale} size={20} />
            <span className="text-caption font-semibold uppercase tracking-wide">{copy.eyebrow}</span>
          </div>
          <h2 className="text-title font-bold">
            {selectedConcept ? copy.concepts[selectedConcept].title : copy.sheetTitle}
          </h2>
          {!selectedConcept && (
            <p className="text-caption leading-relaxed text-label-secondary">{copy.subtitle}</p>
          )}
        </header>

        {!selectedConcept && (
          <Segmented
            label={copy.tabsLabel}
            options={MAIN_TABS}
            value={tab}
            onChange={(next) => setTab(next)}
          />
        )}

        {/* ВКЛАДКА 1: ТЕОРИЯ (КАТАЛОГ ОСНОВ ЛОГИКИ) */}
        {tab === 'theory' && !selectedConcept && (
          <motion.div
            key="tab-theory"
            variants={m.stageSlide}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex flex-col gap-2"
          >
            <Card className="flex flex-col gap-1 border border-ring-green/20 bg-ring-green/5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-caption font-semibold uppercase tracking-wide text-ring-green-label">
                  {copy.theory.progressLabel(studiedConcepts.length, LOGIC_CONCEPTS.length)}
                </span>
                <span className="text-caption font-semibold tabular-nums text-label-secondary">
                  {Math.round(theoryRatio * 100)}%
                </span>
              </div>
              <div className="h-[var(--stride-progress-height)] w-full overflow-hidden rounded-full bg-fill">
                <div
                  className="h-full rounded-full bg-ring-green transition-all duration-300"
                  style={{ width: `${Math.round(theoryRatio * 100)}%` }}
                />
              </div>
              <p className="text-caption leading-relaxed text-label-secondary">{copy.theory.intro}</p>
            </Card>

            {studiedConcepts.length === LOGIC_CONCEPTS.length && (
              <Card className="flex flex-col gap-1 border border-ring-green/35 bg-ring-green/10">
                <div className="flex items-center gap-1.5">
                  <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-green/20 text-ring-green-label">
                    <Icon icon={CheckCircle2} size={18} />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-body font-bold text-ring-green-label">
                      {copy.theory.allStudiedTitle}
                    </span>
                    <span className="text-caption text-label-secondary">{copy.theory.allStudiedHint}</span>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    haptic()
                    setTab('practice')
                  }}
                >
                  <span>{copy.theory.goToPracticeCta}</span>
                  <Icon icon={ArrowRight} size={18} />
                </Button>
              </Card>
            )}

            {CATEGORY_ORDER.map((category) => {
              const ids = LOGIC_CONCEPT_CATEGORIES[category]
              const style = CATEGORY_STYLES[category]
              return (
                <section key={category} className="flex flex-col gap-1">
                  <h3 className="px-0.5 text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.categories[category]}
                  </h3>
                  <div className="grid grid-cols-2 gap-1">
                    {ids.map((id) => {
                      const concept = copy.concepts[id]
                      const studied = studiedConcepts.includes(id)
                      const ConceptIcon = CONCEPT_ICONS[id]
                      return (
                        <motion.button
                          key={id}
                          type="button"
                          whileTap={m.press.whileTap}
                          transition={m.spring}
                          onClick={() => openConcept(id)}
                          className={[
                            'surface relative flex min-h-[var(--stride-tile-compact)] flex-col items-start justify-between rounded-tile p-1.5 text-left',
                            style.tile,
                          ].join(' ')}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span
                              className={[
                                'flex size-[var(--stride-list-icon)] items-center justify-center rounded-full',
                                style.icon,
                              ].join(' ')}
                            >
                              <Icon icon={ConceptIcon} size={19} />
                            </span>
                            {studied && (
                              <span className="flex size-3 items-center justify-center rounded-full bg-ring-green/20 text-ring-green-label">
                                <Icon icon={Check} size={13} />
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex w-full flex-col gap-0.5">
                            <span className="line-clamp-2 text-body font-bold leading-snug">
                              {concept.title}
                            </span>
                            <span className="line-clamp-2 text-caption leading-snug text-label-secondary">
                              {concept.shortHint}
                            </span>
                          </div>
                        </motion.button>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </motion.div>
        )}

        {/* ДЕТАЛЬНАЯ КАРТОЧКА ПРИНЦИПА ТЕОРИИ */}
        {selectedConcept && (
          <motion.div
            key={`concept-${selectedConcept}`}
            variants={m.stageSlide}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex flex-col gap-2"
          >
            {(() => {
              const item = copy.concepts[selectedConcept]
              const ConceptIcon = CONCEPT_ICONS[selectedConcept]
              return (
                <>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-1.5 py-0.5 text-caption font-semibold text-accent">
                      <Icon icon={ConceptIcon} size={14} />
                      <span>{item.formulaBadge}</span>
                    </span>
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-ring-green/15 px-1.5 py-0.5 text-caption font-semibold text-ring-green-label">
                      <Icon icon={Check} size={13} />
                      <span>{copy.theory.studiedBadge}</span>
                    </span>
                  </div>

                  <Card className="flex flex-col gap-1 border border-separator/40">
                    <div className="flex items-center gap-1 text-accent">
                      <Icon icon={BookOpen} size={17} />
                      <span className="text-caption font-semibold uppercase tracking-wide">
                        {copy.theory.essenceLabel}
                      </span>
                    </div>
                    <p className="text-body leading-relaxed">{item.essence}</p>
                  </Card>

                  <Card className="flex flex-col gap-1 border border-ring-red/25 bg-ring-red/5">
                    <div className="flex items-center gap-1 text-ring-red-label">
                      <Icon icon={AlertTriangle} size={17} />
                      <span className="text-caption font-semibold uppercase tracking-wide">
                        {copy.theory.trapLabel}
                      </span>
                    </div>
                    <p className="text-body leading-relaxed">{item.everydayTrap}</p>
                  </Card>

                  <Card className="flex flex-col gap-1 border border-ring-green/30 bg-ring-green/10">
                    <div className="flex items-center gap-1 text-ring-green-label">
                      <Icon icon={Lightbulb} size={17} />
                      <span className="text-caption font-semibold uppercase tracking-wide">
                        {copy.theory.ruleLabel}
                      </span>
                    </div>
                    <p className="text-body font-semibold leading-snug">{item.mentalRule}</p>
                  </Card>

                  <div className="grid grid-cols-2 gap-1 pt-0.5">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        haptic()
                        setSelectedConcept(null)
                        setTab('schemas')
                      }}
                    >
                      <span>{copy.theory.goToSchemasCta}</span>
                    </Button>
                    <Button
                      onClick={() => {
                        haptic()
                        setSelectedConcept(null)
                        setTab('practice')
                      }}
                    >
                      <span>{copy.theory.goToPracticeCta}</span>
                    </Button>
                  </div>
                </>
              )
            })()}
          </motion.div>
        )}

        {/* ВКЛАДКА 2: СХЕМЫ ВЫВОДА (ВАЛИДНАЯ ФОРМА ПРОТИВ ЛОВУШКИ) */}
        {tab === 'schemas' && !selectedConcept && (
          <motion.div
            key="tab-schemas"
            variants={m.stageSlide}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex flex-col gap-2"
          >
            <Card className="bg-fill/40">
              <p className="text-caption leading-relaxed text-label-secondary">{copy.schemas.intro}</p>
            </Card>

            <div className="flex flex-col gap-1">
              <span className="px-0.5 text-caption font-semibold uppercase tracking-wide text-label-secondary">
                {copy.schemas.selectorLabel}
              </span>
              <div className="flex flex-wrap gap-1">
                {LOGIC_SCHEMAS.map((id) => (
                  <Chip
                    key={id}
                    selected={activeSchema === id}
                    onClick={() => {
                      haptic()
                      setActiveSchema(id)
                      setSchemaMode('valid')
                    }}
                  >
                    {copy.schemaCatalog[id].title}
                  </Chip>
                ))}
              </div>
            </div>

            <Card className="flex flex-col gap-1.5">
              <div>
                <h3 className="text-body font-bold">{currentSchema.title}</h3>
                <p className="text-caption text-label-secondary">{currentSchema.subtitle}</p>
              </div>

              <Segmented
                label={copy.schemas.modeLabel}
                options={SCHEMA_MODES}
                value={schemaMode}
                onChange={(next) => {
                  haptic()
                  setSchemaMode(next)
                }}
              />

              <div
                className={[
                  'flex flex-col gap-1.5 rounded-card border p-1.5',
                  schemaMode === 'valid'
                    ? 'border-ring-green/35 bg-ring-green/10'
                    : 'border-ring-red/35 bg-ring-red/10',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={[
                      'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-caption font-semibold',
                      schemaMode === 'valid'
                        ? 'bg-ring-green/20 text-ring-green-label'
                        : 'bg-ring-red/20 text-ring-red-label',
                    ].join(' ')}
                  >
                    <Icon icon={schemaMode === 'valid' ? CheckCircle2 : ShieldAlert} size={14} />
                    <span>{currentSchemaSide.badge}</span>
                  </span>
                </div>

                <div className="rounded-button bg-card/85 p-1.5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.schemas.formulaLabel}
                  </span>
                  <p className="mt-0.5 font-mono text-caption font-bold text-label">
                    {currentSchemaSide.structure}
                  </p>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.schemas.stepsLabel}
                  </span>
                  <div className="rounded-button bg-card/85 px-1.5 py-1 text-caption leading-snug">
                    {currentSchemaSide.premise1}
                  </div>
                  <div className="rounded-button bg-card/85 px-1.5 py-1 text-caption leading-snug">
                    {currentSchemaSide.premise2}
                  </div>
                  <div
                    className={[
                      'rounded-button border px-1.5 py-1 text-body font-bold leading-snug',
                      schemaMode === 'valid'
                        ? 'border-ring-green/40 bg-card text-ring-green-label'
                        : 'border-ring-red/40 bg-card text-ring-red-label',
                    ].join(' ')}
                  >
                    {currentSchemaSide.conclusion}
                  </div>
                </div>

                <div className="pt-0.5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.schemas.verdictLabel}
                  </span>
                  <p className="mt-0.5 text-caption leading-relaxed text-label">
                    {currentSchemaSide.verdict}
                  </p>
                </div>
              </div>

              <Button
                variant="secondary"
                onClick={() => {
                  haptic()
                  setTab('practice')
                }}
              >
                <span>{copy.schemas.trainButton}</span>
                <Icon icon={ArrowRight} size={18} />
              </Button>
            </Card>
          </motion.div>
        )}

        {/* ВКЛАДКА 3: ПРАКТИКА (3 ТРЕНАЖЁРА ЛОГИКИ) */}
        {tab === 'practice' && !selectedConcept && (
          <motion.div
            key="tab-practice"
            variants={m.stageSlide}
            initial="initial"
            animate="animate"
            transition={m.spring}
            className="flex flex-col gap-2"
          >
            <Segmented
              label={copy.practice.modesLabel}
              options={PRACTICE_MODES}
              value={practiceMode}
              onChange={(next) => {
                haptic()
                setPracticeMode(next)
              }}
            />

            {/* РЕЖИМ 1: ДЕДУКТИВНЫЙ ВЫВОД И СИЛЛОГИЗМЫ */}
            {practiceMode === 'deduction' && (
              <div className="flex flex-col gap-2">
                <Card className="flex flex-col gap-1 border border-accent/20 bg-accent/5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-caption font-semibold uppercase tracking-wide text-accent">
                      {copy.practice.deduction.progress(
                        deductionIndex + 1,
                        LOGIC_DEDUCTION_CASES.length,
                        solvedDeductions.length,
                      )}
                    </span>
                    <span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-caption font-semibold text-accent">
                      {currentDeduction.badge}
                    </span>
                  </div>
                  <p className="text-caption leading-relaxed text-label-secondary">
                    {copy.practice.deduction.intro}
                  </p>
                </Card>

                <Card className="flex flex-col gap-1.5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.practice.deduction.premisesLabel}
                  </span>
                  <div className="flex flex-col gap-1">
                    {currentDeduction.premises.map((premise) => (
                      <div
                        key={premise}
                        className="rounded-button bg-fill/60 px-1.5 py-1 text-body leading-snug"
                      >
                        {premise}
                      </div>
                    ))}
                  </div>
                  <p className="pt-0.5 text-body font-bold leading-snug">{currentDeduction.question}</p>

                  <div className="flex flex-col gap-1 pt-0.5">
                    {currentDeduction.options.map((option, idx) => {
                      const chosen = pickedDeduction === idx
                      const isRight = idx === currentDeduction.correctIndex
                      const revealTone = !deductionEval.answered
                        ? 'border-separator/40 bg-background text-label'
                        : isRight
                          ? 'border-ring-green bg-ring-green/15 text-ring-green-label font-semibold'
                          : chosen
                            ? 'border-ring-red bg-ring-red/15 text-ring-red-label'
                            : 'border-separator/25 bg-background/50 text-label-secondary opacity-75'

                      return (
                        <motion.button
                          key={option}
                          type="button"
                          whileTap={deductionEval.answered ? undefined : m.press.whileTap}
                          transition={m.spring}
                          disabled={deductionEval.answered}
                          onClick={() => selectDeductionOption(idx)}
                          className={[
                            'touch flex min-h-[var(--stride-touch)] w-full items-center justify-between gap-1.5 rounded-button border px-1.5 py-1.5 text-left text-body leading-snug transition-colors',
                            revealTone,
                          ].join(' ')}
                        >
                          <span>{option}</span>
                          {deductionEval.answered && isRight && (
                            <Icon icon={Check} size={18} className="shrink-0 text-ring-green-label" />
                          )}
                        </motion.button>
                      )
                    })}
                  </div>
                </Card>

                {deductionEval.answered && (
                  <motion.div
                    variants={m.stageSlide}
                    initial="initial"
                    animate="animate"
                    transition={m.spring}
                  >
                    <Card
                      className={[
                        'flex flex-col gap-1.5 border',
                        deductionEval.correct
                          ? 'border-ring-green/35 bg-ring-green/10'
                          : 'border-warning/35 bg-warning/10',
                      ].join(' ')}
                    >
                      <div className="flex items-center gap-1">
                        <Icon
                          icon={deductionEval.correct ? CheckCircle2 : AlertTriangle}
                          size={18}
                          className={deductionEval.correct ? 'text-ring-green-label' : 'text-warning'}
                        />
                        <span
                          className={[
                            'text-body font-bold',
                            deductionEval.correct ? 'text-ring-green-label' : 'text-warning',
                          ].join(' ')}
                        >
                          {deductionEval.correct
                            ? copy.practice.deduction.correctBadge
                            : copy.practice.deduction.wrongBadge}
                        </span>
                      </div>
                      <div>
                        <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                          {copy.practice.deduction.explanationTitle}
                        </span>
                        <p className="mt-0.5 text-caption leading-relaxed text-label">
                          {currentDeduction.explanation}
                        </p>
                      </div>
                      <Button onClick={nextDeduction}>
                        <Icon
                          icon={deductionIndex < LOGIC_DEDUCTION_CASES.length - 1 ? ArrowRight : RotateCcw}
                          size={18}
                        />
                        <span>
                          {deductionIndex < LOGIC_DEDUCTION_CASES.length - 1
                            ? copy.practice.deduction.nextButton
                            : copy.practice.deduction.restartButton}
                        </span>
                      </Button>
                    </Card>
                  </motion.div>
                )}
              </div>
            )}

            {/* РЕЖИМ 2: АНАТОМИЯ СОФИЗМА (2 ШАГА) */}
            {practiceMode === 'fallacy' && (
              <div className="flex flex-col gap-2">
                <Card className="flex flex-col gap-1 border border-ring-blue/25 bg-ring-blue/5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-caption font-semibold uppercase tracking-wide text-ring-blue-label">
                      {copy.practice.fallacy.progress(
                        fallacyIndex + 1,
                        LOGIC_FALLACY_DRILLS.length,
                        solvedFallacies.length,
                      )}
                    </span>
                    <span className="truncate text-caption font-medium text-label-secondary">
                      {currentFallacyDrill.context}
                    </span>
                  </div>
                  <p className="text-caption leading-relaxed text-label-secondary">
                    {copy.practice.fallacy.intro}
                  </p>
                </Card>

                <Card className="flex flex-col gap-1.5 border border-warning/25 bg-warning/5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-warning">
                    {copy.practice.fallacy.argumentLabel}
                  </span>
                  <p className="whitespace-pre-line text-body font-semibold leading-snug">
                    {currentFallacyDrill.argument}
                  </p>
                </Card>

                <Card className="flex flex-col gap-1.5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.practice.fallacy.step1Title}
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {currentFallacyDrill.fallacyOptions.map((fallacyId) => {
                      const selected = pickedFallacy === fallacyId
                      const isRight = fallacyId === currentFallacyDrill.expectedFallacy
                      const tone =
                        pickedFallacy === null
                          ? 'border-separator/40 bg-background text-label'
                          : isRight
                            ? 'border-ring-green bg-ring-green/15 text-ring-green-label font-semibold'
                            : selected
                              ? 'border-ring-red bg-ring-red/15 text-ring-red-label'
                              : 'border-separator/25 bg-background/50 text-label-secondary opacity-75'

                      return (
                        <motion.button
                          key={fallacyId}
                          type="button"
                          whileTap={pickedFallacy !== null ? undefined : m.press.whileTap}
                          transition={m.spring}
                          disabled={pickedFallacy !== null}
                          onClick={() => {
                            haptic()
                            setPickedFallacy(fallacyId)
                          }}
                          className={[
                            'touch flex min-h-[var(--stride-touch)] items-center justify-center rounded-button border px-1.5 py-1 text-center text-caption font-medium leading-snug transition-colors',
                            tone,
                          ].join(' ')}
                        >
                          {copy.fallacyNames[fallacyId]}
                        </motion.button>
                      )
                    })}
                  </div>

                  {pickedFallacy !== null && (
                    <div className="flex flex-col gap-1 pt-1 row-separator">
                      <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                        {copy.practice.fallacy.step2Title}
                      </span>
                      {currentFallacyDrill.counterOptions.map((counterText, idx) => {
                        const chosen = pickedCounter === idx
                        const isRight = idx === currentFallacyDrill.correctCounterIndex
                        const tone =
                          pickedCounter === null
                            ? 'border-separator/40 bg-background text-label'
                            : isRight
                              ? 'border-ring-green bg-ring-green/15 text-ring-green-label font-semibold'
                              : chosen
                                ? 'border-ring-red bg-ring-red/15 text-ring-red-label'
                                : 'border-separator/25 bg-background/50 text-label-secondary opacity-75'

                        return (
                          <motion.button
                            key={counterText}
                            type="button"
                            whileTap={pickedCounter !== null ? undefined : m.press.whileTap}
                            transition={m.spring}
                            disabled={pickedCounter !== null}
                            onClick={() => selectFallacyCounter(idx)}
                            className={[
                              'touch flex min-h-[var(--stride-touch)] w-full items-center justify-between gap-1.5 rounded-button border px-1.5 py-1.5 text-left text-body leading-snug transition-colors',
                              tone,
                            ].join(' ')}
                          >
                            <span>{counterText}</span>
                            {pickedCounter !== null && isRight && (
                              <Icon icon={Check} size={18} className="shrink-0 text-ring-green-label" />
                            )}
                          </motion.button>
                        )
                      })}
                    </div>
                  )}
                </Card>

                {isFallacyDone && (
                  <motion.div
                    variants={m.stageSlide}
                    initial="initial"
                    animate="animate"
                    transition={m.spring}
                  >
                    <Card
                      className={[
                        'flex flex-col gap-1.5 border',
                        fallacyEval.fullySolved
                          ? 'border-ring-green/35 bg-ring-green/10'
                          : 'border-warning/35 bg-warning/10',
                      ].join(' ')}
                    >
                      <div className="flex items-center gap-1">
                        <Icon
                          icon={fallacyEval.fullySolved ? CheckCircle2 : AlertTriangle}
                          size={18}
                          className={fallacyEval.fullySolved ? 'text-ring-green-label' : 'text-warning'}
                        />
                        <span
                          className={[
                            'text-body font-bold',
                            fallacyEval.fullySolved ? 'text-ring-green-label' : 'text-warning',
                          ].join(' ')}
                        >
                          {fallacyEval.fullySolved
                            ? copy.practice.fallacy.solvedBadge
                            : copy.practice.fallacy.partialBadge}
                        </span>
                      </div>
                      <div>
                        <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                          {copy.practice.fallacy.debriefTitle}
                        </span>
                        <p className="mt-0.5 text-caption leading-relaxed text-label">
                          {currentFallacyDrill.debrief}
                        </p>
                      </div>
                      <Button onClick={nextFallacy}>
                        <Icon
                          icon={fallacyIndex < LOGIC_FALLACY_DRILLS.length - 1 ? ArrowRight : RotateCcw}
                          size={18}
                        />
                        <span>
                          {fallacyIndex < LOGIC_FALLACY_DRILLS.length - 1
                            ? copy.practice.fallacy.nextButton
                            : copy.practice.fallacy.restartButton}
                        </span>
                      </Button>
                    </Card>
                  </motion.div>
                )}
              </div>
            )}

            {/* РЕЖИМ 3: ЛОГИЧЕСКИЙ СКАЛЬПЕЛЬ (ФАКТ / ГИПОТЕЗА / ОЦЕНКА) */}
            {practiceMode === 'razor' && (
              <div className="flex flex-col gap-2">
                <Card className="flex flex-col gap-1 border border-ring-green/25 bg-ring-green/5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-ring-green-label">
                    {copy.practice.razor.progress(
                      razorIndex + 1,
                      LOGIC_RAZOR_ITEMS.length,
                      solvedRazors.length,
                    )}
                  </span>
                  <p className="text-caption leading-relaxed text-label-secondary">
                    {copy.practice.razor.intro}
                  </p>
                </Card>

                <Card className="flex flex-col gap-1.5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.practice.razor.statementLabel}
                  </span>
                  <div className="rounded-button bg-fill/60 p-1.5 text-body font-semibold leading-snug">
                    {currentRazor.statement}
                  </div>

                  <span className="pt-0.5 text-caption font-semibold uppercase tracking-wide text-label-secondary">
                    {copy.practice.razor.promptTitle}
                  </span>
                  <div className="flex flex-col gap-1">
                    {LOGIC_STATEMENT_KINDS.map((kind) => {
                      const chosen = pickedRazorKind === kind
                      const isRight = kind === currentRazor.expectedKind
                      const tone = !razorEval.answered
                        ? 'border-separator/40 bg-background text-label'
                        : isRight
                          ? 'border-ring-green bg-ring-green/15 text-ring-green-label font-semibold'
                          : chosen
                            ? 'border-ring-red bg-ring-red/15 text-ring-red-label'
                            : 'border-separator/25 bg-background/50 text-label-secondary opacity-75'

                      return (
                        <motion.button
                          key={kind}
                          type="button"
                          whileTap={razorEval.answered ? undefined : m.press.whileTap}
                          transition={m.spring}
                          disabled={razorEval.answered}
                          onClick={() => selectRazorKind(kind)}
                          className={[
                            'touch flex min-h-[var(--stride-touch)] w-full items-center justify-between gap-1.5 rounded-button border px-1.5 py-1.5 text-left text-body font-medium transition-colors',
                            tone,
                          ].join(' ')}
                        >
                          <span>{copy.statementKinds[kind].label}</span>
                          {razorEval.answered && isRight && (
                            <Icon icon={Check} size={18} className="shrink-0 text-ring-green-label" />
                          )}
                        </motion.button>
                      )
                    })}
                  </div>
                </Card>

                {razorEval.answered && (
                  <motion.div
                    variants={m.stageSlide}
                    initial="initial"
                    animate="animate"
                    transition={m.spring}
                  >
                    <Card
                      className={[
                        'flex flex-col gap-1.5 border',
                        razorEval.correct
                          ? 'border-ring-green/35 bg-ring-green/10'
                          : 'border-warning/35 bg-warning/10',
                      ].join(' ')}
                    >
                      <div className="flex items-center gap-1">
                        <Icon
                          icon={razorEval.correct ? CheckCircle2 : AlertTriangle}
                          size={18}
                          className={razorEval.correct ? 'text-ring-green-label' : 'text-warning'}
                        />
                        <span
                          className={[
                            'text-body font-bold',
                            razorEval.correct ? 'text-ring-green-label' : 'text-warning',
                          ].join(' ')}
                        >
                          {razorEval.correct
                            ? copy.practice.razor.correctBadge
                            : copy.practice.razor.wrongBadge}
                        </span>
                      </div>
                      <p className="text-caption leading-relaxed text-label">{currentRazor.explanation}</p>
                      <div className="rounded-button bg-card/85 p-1.5 text-caption font-semibold text-ring-green-label">
                        {currentRazor.checkRule}
                      </div>
                      <Button onClick={nextRazor}>
                        <Icon
                          icon={razorIndex < LOGIC_RAZOR_ITEMS.length - 1 ? ArrowRight : RotateCcw}
                          size={18}
                        />
                        <span>
                          {razorIndex < LOGIC_RAZOR_ITEMS.length - 1
                            ? copy.practice.razor.nextButton
                            : copy.practice.razor.restartButton}
                        </span>
                      </Button>
                    </Card>
                  </motion.div>
                )}
              </div>
            )}
          </motion.div>
        )}

        {/* ОБЩИЙ ФУТЕР ФИКСАЦИИ СЕССИИ В ИСТОРИИ ОПОРЫ */}
        {!selectedConcept && (
          <div className="mt-auto pt-1">
            <Button onClick={() => void handleSaveSession()} disabled={saving || saved} className="w-full">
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
