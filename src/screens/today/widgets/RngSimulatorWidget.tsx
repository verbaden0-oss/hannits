import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Dices } from 'lucide-react'
import { ru } from '../../../content/ru'
import { Button, Icon } from '../../../design/components'
import { haptic } from '../../../design/haptics'
import { useMotion } from '../../../design/motion'
import { simulateRngBatch, type RngBatchResult } from '../../../engine/casinoDeconstructor'
import type { BridgeAction, ChatWidgetSpec } from '../../../engine/coach/bridges'

type Spec = Extract<ChatWidgetSpec, { kind: 'rng_simulator' }>

export interface RngSimulatorWidgetProps {
  spec: Spec
  onApplyAction: (action: BridgeAction) => Promise<boolean>
}

export function RngSimulatorWidget({ spec, onApplyAction }: RngSimulatorWidgetProps) {
  const m = useMotion()
  const [result, setResult] = useState<RngBatchResult | null>(null)
  const [saved, setSaved] = useState(false)

  const handleSpin = () => {
    haptic()
    setResult(simulateRngBatch(() => Math.random(), spec.rtpPct, 100))
  }

  const handleConfirm = async () => {
    if (saved) return
    const ok = await onApplyAction({
      kind: 'upsert_belief',
      beliefKind: 'rule',
      statement: spec.beliefTested,
      reframe: ru.coachAi.chat.therapy.widgets.rng.mathFact,
      convictionPct: 25,
    })
    if (ok) {
      haptic()
      setSaved(true)
    }
  }

  return (
    <motion.div
      variants={m.chipPop}
      initial="initial"
      animate="animate"
      transition={m.spring}
      className="surface flex flex-col gap-1.5 rounded-card border border-warning/25 p-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex items-center gap-0.5 rounded-full bg-warning/15 px-1.5 py-0.5 text-tab-label font-semibold text-warning">
          <Icon icon={Dices} size={12} />
          <span>{ru.coachAi.chat.therapy.widgets.rng.badge}</span>
        </span>
        <span className="text-tab-label font-medium text-label-secondary">
          {ru.coachAi.chat.therapy.widgets.rng.rtpLabel(spec.rtpPct)}
        </span>
      </div>

      <p className="text-body font-medium leading-snug text-label">{spec.beliefTested}</p>

      {result && (
        <div className="flex flex-col gap-1 rounded-card bg-fill/70 p-1.5">
          <p className="text-caption font-semibold text-label">
            {ru.coachAi.chat.therapy.widgets.rng.resultLine(result.wins, result.netUnits)}
          </p>
          <p className="text-caption leading-snug text-label-secondary">
            {ru.coachAi.chat.therapy.widgets.rng.mathFact}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <Button variant="secondary" onClick={handleSpin}>
          {result
            ? ru.coachAi.chat.therapy.widgets.rng.respinButton
            : ru.coachAi.chat.therapy.widgets.rng.spinButton}
        </Button>

        {result && !saved && (
          <Button onClick={() => void handleConfirm()}>
            {ru.coachAi.chat.therapy.widgets.rng.confirmInsight}
          </Button>
        )}

        {saved && (
          <div className="inline-flex items-center gap-1 self-start rounded-full bg-ring-green/15 px-2 py-1 text-caption font-semibold text-ring-green-label">
            <Icon icon={Check} size={14} />
            <span>{ru.coachAi.chat.therapy.widgets.rng.savedNote}</span>
          </div>
        )}
      </div>
    </motion.div>
  )
}
