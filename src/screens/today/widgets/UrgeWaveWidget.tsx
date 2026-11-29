import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Pause, Play, Waves } from 'lucide-react'
import { ru } from '../../../content/ru'
import { Button, Icon, Slider } from '../../../design/components'
import { haptic } from '../../../design/haptics'
import { useMotion } from '../../../design/motion'
import type { BridgeAction, ChatWidgetSpec } from '../../../engine/coach/bridges'

type Spec = Extract<ChatWidgetSpec, { kind: 'urge_wave' }>

export interface UrgeWaveWidgetProps {
  spec: Spec
  onApplyAction: (action: BridgeAction) => Promise<boolean>
}

const WAVE_SECONDS = 180

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function UrgeWaveWidget({ spec, onApplyAction }: UrgeWaveWidgetProps) {
  const m = useMotion()
  const [secondsLeft, setSecondsLeft] = useState(WAVE_SECONDS)
  const [running, setRunning] = useState(false)
  const [beforeLevel, setBeforeLevel] = useState(spec.initialIntensity)
  const [afterLevel, setAfterLevel] = useState(Math.max(1, spec.initialIntensity - 3))
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running])

  const isInhale = secondsLeft % 10 >= 6

  const handleSave = async () => {
    if (saved) return
    const ok = await onApplyAction({
      kind: 'log_urge',
      urge: spec.trigger || ru.coachAi.chat.therapy.widgets.urgeWave.badge,
      intensity: beforeLevel,
      intensityAfter: afterLevel,
      copingUsed: ru.coachAi.chat.therapy.widgets.urgeWave.badge,
      outcome: afterLevel < beforeLevel ? 'surf_success' : 'delayed',
    })
    if (ok) {
      haptic()
      setSaved(true)
      setRunning(false)
    }
  }

  return (
    <motion.div
      variants={m.chipPop}
      initial="initial"
      animate="animate"
      transition={m.spring}
      className="surface flex flex-col gap-1.5 rounded-card border border-ring-blue/25 p-2"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-0.5 rounded-full bg-ring-blue/15 px-1.5 py-0.5 text-tab-label font-semibold text-ring-blue-label">
          <Icon icon={Waves} size={12} />
          <span>{ru.coachAi.chat.therapy.widgets.urgeWave.badge}</span>
        </span>
        <span className="font-mono text-body font-bold text-label">{formatTimer(secondsLeft)}</span>
      </div>

      {spec.trigger && <p className="text-caption text-label-secondary">{spec.trigger}</p>}

      {running && (
        <p className="rounded-card bg-ring-blue/10 px-1.5 py-1 text-caption font-medium text-ring-blue-label">
          {isInhale
            ? ru.coachAi.chat.therapy.widgets.urgeWave.inhaleCue
            : ru.coachAi.chat.therapy.widgets.urgeWave.exhaleCue}
        </p>
      )}

      <Button
        variant="secondary"
        onClick={() => {
          haptic()
          setRunning((v) => !v)
        }}
      >
        <Icon icon={running ? Pause : Play} size={15} />
        <span>
          {running
            ? ru.coachAi.chat.therapy.widgets.urgeWave.pauseTimer
            : ru.coachAi.chat.therapy.widgets.urgeWave.startTimer}
        </span>
      </Button>

      {!saved && (
        <div className="flex flex-col gap-1">
          <Slider
            min={1}
            max={10}
            step={1}
            value={beforeLevel}
            onChange={setBeforeLevel}
            label={ru.coachAi.chat.therapy.widgets.urgeWave.beforeIntensity(beforeLevel)}
            valueText={`${beforeLevel}/10`}
          />
          <Slider
            min={1}
            max={10}
            step={1}
            value={afterLevel}
            onChange={setAfterLevel}
            label={ru.coachAi.chat.therapy.widgets.urgeWave.afterIntensity(afterLevel)}
            valueText={`${afterLevel}/10`}
          />
        </div>
      )}

      {saved ? (
        <div className="inline-flex items-center gap-1 self-start rounded-full bg-ring-green/15 px-2 py-1 text-caption font-semibold text-ring-green-label">
          <Icon icon={Check} size={14} />
          <span>{ru.coachAi.chat.therapy.widgets.urgeWave.savedWave}</span>
        </div>
      ) : (
        <Button onClick={() => void handleSave()}>
          {ru.coachAi.chat.therapy.widgets.urgeWave.saveWave}
        </Button>
      )}
    </motion.div>
  )
}
