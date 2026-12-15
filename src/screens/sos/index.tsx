import { useCallback, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, IconButton, Screen, Slider } from '../../design/components'
import { useMotion } from '../../design/motion'
import { warmUpAudio } from '../../design/haptics'
import { useWakeLock } from '../../design/wakeLock'
import { useGoBack } from '../../design/navigation'
import { SosResult } from './SosResult'
import { BreathWord, BreathingOrb, OrbSpace } from './BreathingOrb'
import { StepProgress } from './StepProgress'
import { WaitTimer } from './WaitTimer'

type Phase = 'name' | 'breathe' | 'rate' | 'wait' | 'done'

const DEFAULT_MIN = 3
const ACTIVE_PHASES: readonly Phase[] = ['name', 'breathe', 'rate', 'wait']
const MAX_INTENSITY = 10

/** Всё место под заголовком и отрезками шагов: шар занимает свободное, кнопка стоит у нижнего края. */
const STAGE_HEIGHT = `calc(${[
  '100dvh',
  'env(safe-area-inset-top)',
  'env(safe-area-inset-bottom)',
  'var(--stride-touch)',
  'var(--stride-text-large-title-line)',
  'var(--stride-text-body-line)',
  'var(--stride-space-2)',
  'var(--stride-progress-height)',
  'var(--stride-space-3)',
  'var(--stride-space-4)',
].join(' - ')})`

function StepText({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex flex-col gap-0.5 text-center">
      <h2 className="text-title font-bold">{title}</h2>
      <p className="text-body text-label-secondary">{hint}</p>
    </div>
  )
}

/** Экран «Серфинг тяги»: 4 шага вокруг дышащего шара, на каждом — одно действие; назад по шагам и быстрый выход. */
export function SosScreen() {
  const goBack = useGoBack('/recovery')
  const navigate = useNavigate()
  const source = useLocation().state as { from?: string; shortcut?: boolean } | null
  const fromRecovery = source?.from === '/recovery'
  const m = useMotion()
  const [phase, setPhase] = useState<Phase>('name')
  const [quickPause, setQuickPause] = useState(Boolean(source?.shortcut))
  const [urge, setUrge] = useState('')
  const [intensity, setIntensity] = useState(6)
  const [emotion, setEmotion] = useState('')
  const [minutes, setMinutes] = useState(DEFAULT_MIN)
  const endPause = useCallback(() => {
    setPhase((current) => current === 'wait' ? 'done' : current)
  }, [])

  const finishQuickPause = useCallback(() => setQuickPause(false), [])
  useWakeLock(quickPause || phase === 'breathe' || phase === 'wait')

  if (quickPause) {
    return (
      <Screen title={ru.profile.biometrics.emergencySosAction} back={goBack}>
        <WaitTimer minutes={DEFAULT_MIN} onDone={finishQuickPause} />
        <Button onClick={finishQuickPause}>{ru.sos.next}</Button>
        <Button variant="ghost" onClick={goBack}>{ru.sos.closeWithoutSaving}</Button>
      </Screen>
    )
  }

  const closeToRecovery = () => {
    if (fromRecovery) goBack()
    else navigate('/recovery', { replace: true, state: { dir: 'back' } })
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
      back={phase === 'done' ? undefined : handleBack}
      trailing={phase !== 'name' && phase !== 'done' ? (
        <IconButton icon={X} label={ru.sos.closeWithoutSaving} tone="muted" onClick={goBack} />
      ) : undefined}
    >
      <StepProgress step={stepNumber ?? ACTIVE_PHASES.length} total={ACTIVE_PHASES.length} />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={phase}
          variants={m.stageSlide}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={m.spring}
          className="flex flex-col gap-2"
          style={{ minHeight: STAGE_HEIGHT }}
        >
          {phase === 'name' && (
            <>
              <OrbSpace size="var(--stride-dial-size-large)">
                <BreathingOrb low={0.86} />
              </OrbSpace>
              <StepText title={ru.sos.nameTitle} hint={ru.sos.nameHint} />
              <input
                className="field"
                value={urge}
                onChange={(e) => setUrge(e.target.value)}
                placeholder={ru.sos.namePlaceholder}
                aria-label={ru.sos.nameTitle}
              />
              <Button
                onClick={() => {
                  warmUpAudio()
                  setPhase('breathe')
                }}
              >
                {ru.sos.next}
              </Button>
            </>
          )}

          {phase === 'breathe' && (
            <>
              <OrbSpace size="var(--stride-timer-size)">
                <BreathingOrb>
                  <BreathWord className="text-[length:min(var(--stride-text-large-title),calc(var(--stride-timer-size)*0.13))] font-bold leading-none" />
                </BreathingOrb>
              </OrbSpace>
              <StepText title={ru.sos.breatheTitle} hint={ru.sos.breatheHint} />
              <Button onClick={() => setPhase('rate')}>{ru.sos.next}</Button>
            </>
          )}

          {phase === 'rate' && (
            <>
              {/* Чем сильнее тяга, тем больше шар */}
              <OrbSpace size="var(--stride-dial-size-large)">
                <BreathingOrb still={0.6 + (intensity / MAX_INTENSITY) * 0.4} />
              </OrbSpace>
              <StepText title={ru.sos.rateTitle} hint={ru.sos.rateHint} />
              <Slider
                label={ru.sos.strengthLabel}
                min={1}
                max={MAX_INTENSITY}
                value={intensity}
                onChange={setIntensity}
                valueText={ru.sos.intensity(intensity)}
              />
              <label className="flex flex-col gap-0.5">
                <span className="text-body">{ru.sos.emotionLabel}</span>
                <input
                  className="field"
                  value={emotion}
                  onChange={(e) => setEmotion(e.target.value)}
                  placeholder={ru.sos.emotionPlaceholder}
                />
              </label>
              <Button
                onClick={() => {
                  warmUpAudio()
                  setPhase('wait')
                }}
              >
                {ru.sos.next}
              </Button>
            </>
          )}

          {phase === 'wait' && (
            <>
              <WaitTimer minutes={minutes} onDone={endPause} />
              <StepText title={ru.sos.waitTitle} hint={ru.sos.waitHint} />
              <Slider
                label={ru.sos.minutesLabel}
                min={1}
                max={20}
                value={minutes}
                onChange={setMinutes}
                valueText={ru.common.minutes(minutes)}
              />
              <Button variant="secondary" onClick={endPause}>
                {ru.sos.finishEarly}
              </Button>
            </>
          )}

          {phase === 'done' && (
            <SosResult
              urge={urge}
              intensity={intensity}
              emotion={emotion}
              onSaved={goBack}
              onRepeat={() => setPhase('name')}
              onClose={closeToRecovery}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </Screen>
  )
}
