import { useCallback, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Icon, IconButton, Screen, Slider } from '../../design/components'
import { useMotion } from '../../design/motion'
import { warmUpAudio } from '../../design/haptics'
import { useWakeLock } from '../../design/wakeLock'
import { useGoBack } from '../../design/navigation'
import { today } from '../../engine/dates'
import { useRecoveryStore } from '../../state/recovery'
import { addUrge } from '../../state/urges'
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
  const refreshUrges = useRecoveryStore((s) => s.refreshUrges)
  const m = useMotion()
  const [phase, setPhase] = useState<Phase>('name')
  const [urge, setUrge] = useState('')
  const [intensity, setIntensity] = useState(6)
  const [emotion, setEmotion] = useState('')
  const [minutes, setMinutes] = useState(DEFAULT_MIN)
  const waveOver = useCallback(() => setPhase('done'), [])

  useWakeLock(phase === 'breathe' || phase === 'wait')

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
      trailing={phase !== 'name' ? <IconButton icon={X} label={ru.common.close} tone="muted" onClick={() => goBack()} /> : undefined}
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
              <WaitTimer minutes={minutes} onDone={waveOver} />
              <StepText title={ru.sos.waitTitle} hint={ru.sos.waitHint} />
              <Slider
                label={ru.sos.minutesLabel}
                min={1}
                max={20}
                value={minutes}
                onChange={setMinutes}
                valueText={ru.common.minutes(minutes)}
              />
              <Button variant="secondary" onClick={waveOver}>
                {ru.sos.finishEarly}
              </Button>
            </>
          )}

          {phase === 'done' && (
            <>
              <OrbSpace size="var(--stride-dial-size-large)">
                <BreathingOrb still={0.8}>
                  <motion.span className="flex" variants={m.checkPop} initial="initial" animate="animate" transition={m.springGentle}>
                    <Icon icon={Check} size={56} />
                  </motion.span>
                </BreathingOrb>
              </OrbSpace>
              <StepText title={ru.sos.doneTitle} hint={ru.sos.doneHint} />
              <Button onClick={finish}>{ru.sos.finish}</Button>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </Screen>
  )
}
