import { useEffect, useRef, useState } from 'react'
import { ru } from '../../content/ru'
import { Button, Sheet } from '../../design/components'
import { openChatSheet } from '../../design/navigation'
import { today } from '../../engine/dates'
import { toggleDistortion } from '../../engine/coach/distortions'
import { detectCrisis } from '../../engine/coach/crisis'
import { useRecoveryStore } from '../../state/recovery'
import { useCoachAiStore } from '../../state/coachAi'
import { useSyncStore } from '../../state/sync'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { RecoveryStepNav } from './RecoveryStepNav'
import { ThoughtConsentSheet } from './ThoughtConsentSheet'
import { ThoughtRecordSteps, type ThoughtRecordFields } from './ThoughtRecordSteps'

export interface ThoughtRecordSheetProps {
  open: boolean
  onClose: () => void
  onBack?: () => void
}

const EMPTY: ThoughtRecordFields = {
  situation: '',
  automaticThought: '',
  emotions: '',
  evidenceFor: '',
  evidenceAgainst: '',
  balancedThought: '',
  action: '',
}

/** КПТ-дневник из семи колонок: отделить факт от автоматической мысли. */
export function ThoughtRecordSheet({ open, onClose, onBack }: ThoughtRecordSheetProps) {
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

  const setField = (key: keyof ThoughtRecordFields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }))
  }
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

  const isCrackActive = fields.automaticThought.trim().length >= 10 && !analyzing

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        onBack={step > 1 ? () => setStep((current) => Math.max(1, current - 1)) : onBack}
        label={ru.plan.recovery.thought.title}
      >
        <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
          <div ref={stepTopRef}>
            <h2 className="text-title font-bold">{ru.plan.recovery.thought.title}</h2>
            <p className="text-body text-label-secondary">{ru.plan.recovery.thought.intro}</p>
          </div>
          <p className="text-body text-label-secondary">{ru.plan.recovery.thought.steps[step - 1]}</p>

          <ThoughtRecordSteps
            step={step}
            fields={fields}
            onChangeField={setField}
            supportContact={recoveryPlan.supportContact}
            crisisActive={crisisActive}
            onCloseCrisis={() => setCrisisActive(false)}
            analyzing={analyzing}
            isCrackActive={isCrackActive}
            onCrackThought={() => void handleCrackThought()}
            onCancelAnalysis={handleCancelAnalysis}
            distortions={distortions}
            payoff={payoff}
            counter={counter}
            insightAction={insightAction}
            onDistortionsChange={setDistortions}
            onTakeCounter={handleTakeCounter}
            onTakeAction={handleTakeAction}
            isCounterTaken={isCounterTaken}
            isActionAdded={isActionAdded}
            showManualChips={showManualChips}
            onHideManualChips={() => setShowManualChips(false)}
            onToggleManualDistortion={toggleManualDistortion}
          />

          {step >= 2 && Boolean(fields.automaticThought.trim()) && Boolean(coachSettings?.enabled && syncSession?.token) && (
            <Button
              variant="secondary"
              onClick={() => {
                const autoThought = fields.automaticThought.trim()
                const context = {
                  id: 'draft',
                  date: today(),
                  situation: fields.situation,
                  automaticThought: fields.automaticThought,
                  emotions: fields.emotions,
                  evidenceFor: fields.evidenceFor,
                  evidenceAgainst: fields.evidenceAgainst,
                  balancedThought: fields.balancedThought,
                  distortions,
                }
                onClose()
                openChatSheet({
                  mode: 'cbt_dialogue',
                  prompt: ru.plan.recovery.thoughtHub.promptFromThought(today(), autoThought),
                  thoughtContext: context,
                })
              }}
            >
              {ru.plan.recovery.thought.discussInChat}
            </Button>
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
