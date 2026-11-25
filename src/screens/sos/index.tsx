import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Activity, CheckCircle2, Timer, Waves, Wind, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon, Screen, Slider } from '../../design/components'
import { useMotion } from '../../design/motion'
import { haptic } from '../../design/haptics'
import { useGoBack } from '../../design/navigation'
import { today } from '../../engine/dates'
import { breathingPhase } from '../../engine/breathing'
import { useRecoveryStore } from '../../state/recovery'
import { addUrge } from '../../state/urges'

type Phase = 'name' | 'breathe' | 'rate' | 'wait' | 'done'

const DEFAULT_MIN = 3
const ACTIVE_PHASES: readonly Phase[] = ['name', 'breathe', 'rate', 'wait']

/** Не даём экрану гаснуть во время практики (где поддерживается Wake Lock). */
function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const request = () => {
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (cancelled) void l.release()
          else lock = l
        })
        .catch(() => undefined)
    }
    request()
    const onVisible = () => {
      if (document.visibilityState === 'visible') request()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => undefined)
    }
  }, [active])
}

/** Дышащий круг в духе Apple Mindfulness: 4 с вдох / 4 с задержка / 6 с выдох, с мягкими концентрическими ореолами. */
function BreathingCircle() {
  const m = useMotion()
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    const started = Date.now()
    const tick = () => {
      setPhase(breathingPhase(Date.now() - started))
    }
    tick()
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [])
  const label = ru.sos.breathePhases[phase]
  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <div className="relative flex size-[var(--stride-timer-size)] items-center justify-center">
        {!m.reduced && (
          <motion.span
            className="pointer-events-none absolute inset-0 rounded-full border border-ring-blue/30 bg-ring-blue/5"
            animate={{ scale: [0.76, 1.08, 1.08, 0.76], opacity: [0.25, 0.65, 0.65, 0.25] }}
            transition={{ duration: 14, times: [0, 4 / 14, 8 / 14, 1], repeat: Infinity, ease: 'easeInOut' }}
            aria-hidden="true"
          />
        )}
        <motion.span
          className="relative flex size-[var(--stride-timer-size)] items-center justify-center rounded-full bg-ring-blue/15 text-title font-semibold text-ring-blue-label shadow-inner"
          animate={{ scale: m.reduced ? 1 : [0.7, 1, 1, 0.7] }}
          transition={m.reduced ? { duration: 0 } : { duration: 14, times: [0, 4 / 14, 8 / 14, 1], repeat: Infinity, ease: 'easeInOut' }}
          aria-live="off"
        >
          {label}
        </motion.span>
      </div>
    </div>
  )
}

/** Таймер ожидания спада волны: обратный отсчёт с мягким кольцом. */
function WaitTimer({ minutes, onDone }: { minutes: number; onDone: () => void }) {
  const total = minutes * 60
  const [left, setLeft] = useState(total)
  const done = useRef(false)
  useWakeLock(true)
  useEffect(() => {
    done.current = false
    setLeft(total)
    const started = Date.now()
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000)
      const rest = Math.max(0, total - elapsed)
      setLeft(rest)
      if (rest === 0 && !done.current) {
        done.current = true
        clearInterval(id)
        haptic([12, 40, 18])
        onDone()
      }
    }, 250)
    return () => clearInterval(id)
  }, [total, onDone])
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return (
    <div className="flex flex-col items-center gap-1.5 py-1">
      <BreathingCircle />
      <span className="text-[length:var(--stride-text-timer)] font-bold tabular-nums">
        {mm}:{ss}
      </span>
    </div>
  )
}

/** Экран «Серфинг тяги»: 4 шага в едином карточном стиле Опоры с пошаговым возвратом и кнопкой быстрого выхода. */
export function SosScreen() {
  const goBack = useGoBack('/recovery')
  const refreshUrges = useRecoveryStore((s) => s.refreshUrges)
  const m = useMotion()
  const [phase, setPhase] = useState<Phase>('name')
  const [urge, setUrge] = useState('')
  const [intensity, setIntensity] = useState(6)
  const [emotion, setEmotion] = useState('')
  const [minutes, setMinutes] = useState(DEFAULT_MIN)

  const finish = () => {
    addUrge({ date: today(), urge: urge.trim() || '—', intensity, emotion: emotion.trim() || null })
    refreshUrges()
    goBack()
  }

  const handleBack = () => {
    if (phase === 'breathe') setPhase('name')
    else if (phase === 'rate') setPhase('breathe')
    else if (phase === 'wait') setPhase('rate')
    else goBack()
  }

  const stepIndex = ACTIVE_PHASES.indexOf(phase)
  const stepNumber = stepIndex >= 0 ? stepIndex + 1 : null

  return (
    <Screen
      title={ru.sos.title}
      subtitle={stepNumber ? ru.plan.recovery.stepper.step(stepNumber, ACTIVE_PHASES.length) : undefined}
      back={handleBack}
      trailing={
        phase !== 'name' ? (
          <motion.button
            type="button"
            whileTap={m.pressIcon.whileTap}
            transition={m.spring}
            onClick={() => {
              haptic()
              goBack()
            }}
            aria-label={ru.common.close}
            className="touch flex items-center justify-center rounded-full text-label-secondary"
          >
            <Icon icon={X} size={22} />
          </motion.button>
        ) : undefined
      }
    >
      {stepNumber !== null && (
        <div className="h-[var(--stride-progress-height)] w-full overflow-hidden rounded-full bg-fill">
          <motion.div
            className="h-full rounded-full bg-ring-blue"
            initial={false}
            animate={{ width: `${(stepNumber / ACTIVE_PHASES.length) * 100}%` }}
            transition={m.spring}
          />
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={phase}
          variants={m.stageSlide}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={m.spring}
          className="flex flex-col gap-2"
        >
          {phase === 'name' && (
            <>
              <Card padding={2} className="flex items-start gap-1.5 border border-ring-blue/25 bg-ring-blue/5">
                <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
                  <Icon icon={Waves} size={20} />
                </span>
                <p className="text-body leading-snug">{ru.sos.intro}</p>
              </Card>

              <Card padding={2} className="flex flex-col gap-1.5">
                <div>
                  <h2 className="text-title font-bold">{ru.sos.nameTitle}</h2>
                  <p className="text-caption text-label-secondary">{ru.sos.nameHint}</p>
                </div>
                <input
                  className="field bg-background"
                  value={urge}
                  onChange={(e) => setUrge(e.target.value)}
                  placeholder={ru.sos.namePlaceholder}
                  aria-label={ru.sos.nameTitle}
                />
              </Card>

              <Button
                onClick={() => {
                  haptic()
                  setPhase('breathe')
                }}
              >
                {ru.sos.next}
              </Button>
            </>
          )}

          {phase === 'breathe' && (
            <>
              <Card padding={2} className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
                    <Icon icon={Wind} size={20} />
                  </span>
                  <div>
                    <h2 className="text-title font-bold">{ru.sos.breatheTitle}</h2>
                    <p className="text-caption text-label-secondary">{ru.sos.breatheHint}</p>
                  </div>
                </div>
                <BreathingCircle />
              </Card>

              <Button
                onClick={() => {
                  haptic()
                  setPhase('rate')
                }}
              >
                {ru.sos.next}
              </Button>
            </>
          )}

          {phase === 'rate' && (
            <>
              <Card padding={2} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
                    <Icon icon={Activity} size={20} />
                  </span>
                  <div>
                    <h2 className="text-title font-bold">{ru.sos.rateTitle}</h2>
                    <p className="text-caption text-label-secondary">{ru.sos.rateHint}</p>
                  </div>
                </div>

                <Slider
                  label={ru.sos.rateTitle}
                  min={1}
                  max={10}
                  value={intensity}
                  onChange={setIntensity}
                  valueText={ru.sos.intensity(intensity)}
                />

                <label className="flex flex-col gap-0.5 pt-0.5">
                  <span className="px-0.5 text-caption font-semibold uppercase text-label-secondary">
                    {ru.sos.emotionLabel}
                  </span>
                  <input
                    className="field bg-background"
                    value={emotion}
                    onChange={(e) => setEmotion(e.target.value)}
                    placeholder={ru.sos.emotionPlaceholder}
                  />
                </label>
              </Card>

              <Button
                onClick={() => {
                  haptic()
                  setPhase('wait')
                }}
              >
                {ru.sos.next}
              </Button>
            </>
          )}

          {phase === 'wait' && (
            <>
              <Card padding={2} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
                    <Icon icon={Timer} size={20} />
                  </span>
                  <div>
                    <h2 className="text-title font-bold">{ru.sos.waitTitle}</h2>
                    <p className="text-caption text-label-secondary">{ru.sos.waitHint}</p>
                  </div>
                </div>
                <Slider
                  label={ru.sos.minutesLabel}
                  min={1}
                  max={20}
                  value={minutes}
                  onChange={setMinutes}
                  valueText={ru.common.minutes(minutes)}
                />
                <WaitTimer minutes={minutes} onDone={() => setPhase('done')} />
              </Card>

              <Button
                variant="secondary"
                onClick={() => {
                  haptic()
                  setPhase('done')
                }}
              >
                {ru.sos.finishEarly}
              </Button>
            </>
          )}

          {phase === 'done' && (
            <Card padding={3} className="flex flex-col items-center gap-2 text-center">
              <span className="flex size-[var(--stride-timer-size)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
                <Icon icon={CheckCircle2} size={64} />
              </span>
              <h2 className="text-title font-bold">{ru.sos.doneTitle}</h2>
              <p className="text-body text-label-secondary">{ru.sos.doneHint}</p>
              <Button className="mt-1 w-full" onClick={finish}>
                {ru.sos.finish}
              </Button>
            </Card>
          )}
        </motion.div>
      </AnimatePresence>
    </Screen>
  )
}
