import { useEffect, useRef, useState } from 'react'
import { Loader2, ScanSearch, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Chip, Icon, Sheet } from '../../design/components'
import { today } from '../../engine/dates'
import { DISTORTIONS, toggleDistortion } from '../../engine/coach/distortions'
import { detectCrisis } from '../../engine/coach/crisis'
import { useRecoveryStore } from '../../state/recovery'
import { useCoachAiStore } from '../../state/coachAi'
import { useSyncStore } from '../../state/sync'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { RecoveryStepNav } from './RecoveryStepNav'
import { CrisisCard } from './CrisisCard'
import { ThoughtConsentSheet } from './ThoughtConsentSheet'
import { ThoughtInsight } from './ThoughtInsight'

export interface ThoughtRecordSheetProps {
  open: boolean
  onClose: () => void
}

const EMPTY = {
  situation: '',
  automaticThought: '',
  emotions: '',
  evidenceFor: '',
  evidenceAgainst: '',
  balancedThought: '',
  action: '',
}

/** КПТ-дневник из семи колонок: отделить факт от автоматической мысли. */
export function ThoughtRecordSheet({ open, onClose }: ThoughtRecordSheetProps) {
  const saveThought = useRecoveryStore((s) => s.saveThought)
  const recoveryPlan = useRecoveryStore((s) => s.plan)
  const toast = useUiStore((s) => s.toast)

  const syncSession = useSyncStore((s) => s.session)
  const hasThoughtConsent = useCoachAiStore((s) => s.hasThoughtConsent)
  const setThoughtConsent = useCoachAiStore((s) => s.setThoughtConsent)
  const analyzeThought = useCoachAiStore((s) => s.analyzeThought)
  const coachSettings = useCoachAiStore((s) => s.settings)

  const [fields, setFields] = useState(EMPTY)
  const [step, setStep] = useState(1)
  const stepTopRef = useRef<HTMLDivElement>(null)

  // Состояния ИИ-разбора мысли
  const [analyzing, setAnalyzing] = useState(false)
  const [showConsentSheet, setShowConsentSheet] = useState(false)
  const [crisisActive, setCrisisActive] = useState(false)
  const [showManualChips, setShowManualChips] = useState(false)
  const [distortions, setDistortions] = useState<string[]>([])
  const [payoff, setPayoff] = useState('')
  const [counter, setCounter] = useState('')
  const [insightAction, setInsightAction] = useState<{ text: string; minutes: number } | null>(null)
  const [aiAssisted, setAiAssisted] = useState(false)
  const [isCounterTaken, setIsCounterTaken] = useState(false)
  const [isActionAdded, setIsActionAdded] = useState(false)

  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!open) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
        abortControllerRef.current = null
      }
      return
    }
    setFields(EMPTY)
    setStep(1)
    setAnalyzing(false)
    setShowConsentSheet(false)
    setCrisisActive(false)
    setShowManualChips(false)
    setDistortions([])
    setPayoff('')
    setCounter('')
    setInsightAction(null)
    setAiAssisted(false)
    setIsCounterTaken(false)
    setIsActionAdded(false)
  }, [open])

  useEffect(() => {
    if (open) stepTopRef.current?.scrollIntoView({ block: 'start' })
  }, [open, step])

  const set = (key: keyof typeof EMPTY) => (value: string) => setFields((prev) => ({ ...prev, [key]: value }))
  const hasSituation = Boolean(fields.situation.trim() || fields.automaticThought.trim())

  const executeAnalysis = async (text: string, token: string) => {
    const controller = new AbortController()
    abortControllerRef.current = controller
    setAnalyzing(true)

    try {
      const result = await analyzeThought(text, token, controller.signal)
      if (result?.crisis) {
        setCrisisActive(true)
        setAnalyzing(false)
        return
      }

      if (result) {
        const foundDistortions = result.distortions ?? []
        setDistortions(foundDistortions)
        setPayoff(result.payoff ?? '')
        setCounter(result.counter ?? '')
        setInsightAction(result.action ?? null)
        setAiAssisted(true)

        // Предзаполняем поля шага 3, только если они пусты (не перезаписываем введенное пользователем)
        if (result.counter) {
          setFields((prev) => {
            if (prev.balancedThought.trim() === '') {
              setIsCounterTaken(true)
              return { ...prev, balancedThought: result.counter! }
            }
            return prev
          })
        }
        if (result.action) {
          setFields((prev) => {
            if (prev.action.trim() === '') {
              return { ...prev, action: result.action!.text }
            }
            return prev
          })
        }
      } else {
        toast(ru.coachAi.thought.error)
        setShowManualChips(true)
      }
    } catch {
      if (controller.signal.aborted) {
        return
      }
      toast(ru.coachAi.thought.error)
      setShowManualChips(true)
    } finally {
      setAnalyzing(false)
      abortControllerRef.current = null
    }
  }

  const handleCrackThought = async () => {
    const text = fields.automaticThought.trim()
    if (text.length < 10) return

    // 1. Проверка кризиса на устройстве до любого сетевого обращения
    if (detectCrisis(text, ru.coachAi.lexicon.crisis)) {
      setCrisisActive(true)
      return
    }

    // 2. Если нет согласия уровня 2 — спрашиваем согласие
    if (!hasThoughtConsent) {
      setShowConsentSheet(true)
      return
    }

    // 3. Если офлайн, нет токена или ИИ выключен — открываем ручной выбор искажений
    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false
    const token = syncSession?.token
    const isAiEnabled = Boolean(coachSettings?.enabled)

    if (!isOnline || !token || !isAiEnabled) {
      setShowManualChips(true)
      return
    }

    await executeAnalysis(text, token)
  }

  const handleCancelAnalysis = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setAnalyzing(false)
  }

  const handleConsentAccept = () => {
    setThoughtConsent(true)
    setShowConsentSheet(false)
    const text = fields.automaticThought.trim()
    const token = syncSession?.token
    const isAiEnabled = Boolean(coachSettings?.enabled)
    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false

    if (token && isAiEnabled && isOnline) {
      void executeAnalysis(text, token)
    } else {
      setShowManualChips(true)
    }
  }

  const handleConsentManual = () => {
    setShowConsentSheet(false)
    setShowManualChips(true)
  }

  const toggleManualDistortion = (id: string) => {
    setDistortions((prev) => toggleDistortion(prev, id))
  }

  const handleTakeCounter = (text: string) => {
    setFields((prev) => ({ ...prev, balancedThought: text }))
    setIsCounterTaken(true)
  }

  const handleTakeAction = async (actionText: string, minutes: number) => {
    try {
      await useTaskStore.getState().add({
        title: actionText,
        durationMin: minutes,
      })
      setIsActionAdded(true)
      toast(ru.coachAi.thought.addedToToday)
      setFields((prev) => ({
        ...prev,
        action: prev.action.trim() === '' ? actionText : prev.action,
      }))
    } catch {
      toast(ru.common.saveError)
    }
  }

  const save = async () => {
    if (!hasSituation) return
    try {
      await saveThought({
        date: today(),
        ...fields,
        situation: fields.situation.trim(),
        automaticThought: fields.automaticThought.trim(),
        distortions: distortions.length > 0 ? distortions : undefined,
        payoff: payoff.trim() || undefined,
        aiAssisted: aiAssisted || undefined,
      })
      toast(ru.plan.recovery.thought.saved)
      onClose()
    } catch {
      toast(ru.common.saveError)
    }
  }

  const field = (key: keyof typeof EMPTY, label: string, rows = 2) => (
    <label className="flex flex-col gap-0.5">
      <span className="text-caption font-semibold text-label-secondary">{label}</span>
      <textarea
        className="field resize-none bg-background"
        rows={rows}
        value={fields[key]}
        onChange={(e) => set(key)(e.target.value)}
        aria-label={label}
      />
    </label>
  )

  const isCrackActive = fields.automaticThought.trim().length >= 10 && !analyzing

  return (
    <>
      <Sheet open={open} onClose={onClose} label={ru.plan.recovery.thought.title}>
        <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
          <div ref={stepTopRef}>
            <h2 className="text-title font-bold">{ru.plan.recovery.thought.title}</h2>
            <p className="text-body text-label-secondary">{ru.plan.recovery.thought.intro}</p>
          </div>
          <p className="text-body text-label-secondary">{ru.plan.recovery.thought.steps[step - 1]}</p>

          {step === 1 && (
            <>
              {field('situation', ru.plan.recovery.thought.situation)}
              {field('automaticThought', ru.plan.recovery.thought.automatic)}

              {/* Кризисная карточка (если в тексте обнаружены суицидальные маркеры) */}
              {crisisActive && (
                <CrisisCard
                  supportContact={recoveryPlan.supportContact}
                  onClose={() => setCrisisActive(false)}
                />
              )}

              {/* Кнопка «Вскрыть мысль» */}
              {!crisisActive && (
                <div className="flex flex-col gap-1">
                  {!analyzing && (
                    <Button
                      variant="secondary"
                      className="bg-background text-accent"
                      disabled={!isCrackActive}
                      onClick={() => void handleCrackThought()}
                    >
                      <Icon icon={ScanSearch} size={18} />
                      {ru.coachAi.thought.action}
                    </Button>
                  )}

                  {/* Скелетон загрузки с кнопкой «Отмена» */}
                  {analyzing && (
                    <Card padding={2} className="flex flex-col gap-1.5 border-accent/20 bg-accent/5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1 text-accent">
                          <Icon icon={Loader2} size={18} className="animate-spin" />
                          <span className="text-body font-semibold">{ru.coachAi.thought.analyzing}</span>
                        </div>
                        <Button variant="ghost" className="text-caption" onClick={handleCancelAnalysis}>
                          <Icon icon={X} size={16} />
                          {ru.coachAi.thought.cancel}
                        </Button>
                      </div>
                      <div className="flex flex-col gap-1 animate-pulse">
                        <div className="h-4 w-3/4 rounded-full bg-accent/15" />
                        <div className="h-3 w-1/2 rounded-full bg-accent/10" />
                        <div className="h-10 w-full rounded-field bg-card/60" />
                      </div>
                    </Card>
                  )}

                  {/* Инсайт ИИ */}
                  {(distortions.length > 0 || payoff || counter || insightAction) && !analyzing && (
                    <ThoughtInsight
                      distortions={distortions}
                      payoff={payoff}
                      counter={counter}
                      action={insightAction ?? undefined}
                      onDistortionsChange={setDistortions}
                      onTakeCounter={handleTakeCounter}
                      onTakeAction={handleTakeAction}
                      isCounterTaken={isCounterTaken}
                      isActionAdded={isActionAdded}
                    />
                  )}

                  {/* Ручной выбор когнитивных искажений (офлайн или по желанию пользователя) */}
                  {showManualChips && !analyzing && (
                    <Card padding={2} className="flex flex-col gap-1 bg-card/60">
                      <div className="flex items-center justify-between">
                        <span className="text-body font-semibold">
                          {ru.coachAi.thought.manualDistortionsTitle}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowManualChips(false)}
                          aria-label={ru.common.cancel}
                          className="touch flex items-center justify-center text-label-secondary"
                        >
                          <Icon icon={X} size={16} />
                        </button>
                      </div>
                      <p className="text-caption text-label-secondary">
                        {ru.coachAi.thought.manualDistortionsHint}
                      </p>
                      <div className="flex flex-wrap gap-0.5 pt-0.5">
                        {DISTORTIONS.map((id) => {
                          const isSelected = distortions.includes(id)
                          const label = ru.coachAi.distortions[id]?.name ?? id
                          const hint = ru.coachAi.distortions[id]?.hint
                          return (
                            <Chip
                              key={id}
                              selected={isSelected}
                              onClick={() => toggleManualDistortion(id)}
                              title={hint}
                            >
                              {label}
                            </Chip>
                          )
                        })}
                      </div>
                    </Card>
                  )}
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <>
              {field('emotions', ru.plan.recovery.thought.emotions)}
              {field('evidenceFor', ru.plan.recovery.thought.evidenceFor, 3)}
              {field('evidenceAgainst', ru.plan.recovery.thought.evidenceAgainst, 3)}
            </>
          )}

          {step === 3 && (
            <>
              {field('balancedThought', ru.plan.recovery.thought.balanced, 3)}
              {field('action', ru.plan.recovery.thought.action)}
            </>
          )}

          <RecoveryStepNav
            step={step}
            total={3}
            canContinue={step === 1 ? hasSituation : true}
            isLast={step === 3}
            onBack={() => setStep((current) => Math.max(1, current - 1))}
            onContinue={() => (step === 3 ? void save() : setStep((current) => Math.min(3, current + 1)))}
          />
        </div>
      </Sheet>

      {/* Шторка согласия на анализ мысли (Уровень 2) */}
      <ThoughtConsentSheet
        open={showConsentSheet}
        onClose={() => setShowConsentSheet(false)}
        onAccept={handleConsentAccept}
        onManual={handleConsentManual}
      />
    </>
  )
}
