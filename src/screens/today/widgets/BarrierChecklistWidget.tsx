import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Plus, ShieldCheck } from 'lucide-react'
import { ru } from '../../../content/ru'
import { Icon } from '../../../design/components'
import { haptic } from '../../../design/haptics'
import { useMotion } from '../../../design/motion'
import type { BarrierLayerKey, BridgeAction, ChatWidgetSpec } from '../../../engine/coach/bridges'

type Spec = Extract<ChatWidgetSpec, { kind: 'barrier_checklist' }>

export interface BarrierChecklistWidgetProps {
  spec: Spec
  existingBarriers: readonly string[]
  onApplyAction: (action: BridgeAction) => Promise<boolean>
}

export function BarrierChecklistWidget({
  spec,
  existingBarriers,
  onApplyAction,
}: BarrierChecklistWidgetProps) {
  const m = useMotion()
  const [addedKeys, setAddedKeys] = useState<Record<string, boolean>>({})

  const toggleItem = async (key: BarrierLayerKey) => {
    const label = ru.coachAi.chat.therapy.widgets.barriers.items[key]
    if (addedKeys[key] || existingBarriers.includes(label)) return
    const ok = await onApplyAction({
      kind: 'add_recovery_item',
      field: 'barriers',
      text: label,
    })
    if (ok) {
      haptic()
      setAddedKeys((prev) => ({ ...prev, [key]: true }))
    }
  }

  return (
    <motion.div
      variants={m.chipPop}
      initial="initial"
      animate="animate"
      transition={m.spring}
      className="surface flex flex-col gap-1.5 rounded-card border border-ring-green/25 p-2"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-0.5 rounded-full bg-ring-green/15 px-1.5 py-0.5 text-tab-label font-semibold text-ring-green-label">
          <Icon icon={ShieldCheck} size={12} />
          <span>{ru.coachAi.chat.therapy.widgets.barriers.badge}</span>
        </span>
      </div>

      {spec.contextNote && <p className="text-caption text-label-secondary">{spec.contextNote}</p>}

      <div className="flex flex-col gap-1">
        {spec.recommended.map((key) => {
          const text = ru.coachAi.chat.therapy.widgets.barriers.items[key]
          const isAdded = Boolean(addedKeys[key] || existingBarriers.includes(text))
          return (
            <motion.button
              key={key}
              type="button"
              disabled={isAdded}
              whileTap={isAdded ? undefined : m.press.whileTap}
              transition={m.spring}
              onClick={() => void toggleItem(key)}
              className={[
                'touch flex items-center justify-between gap-1.5 rounded-card px-2 py-1.5 text-left text-caption transition-colors',
                isAdded ? 'bg-ring-green/10 text-ring-green-label' : 'bg-fill text-label',
              ].join(' ')}
            >
              <span className="min-w-0 flex-1 leading-snug">{text}</span>
              <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold">
                <Icon icon={isAdded ? Check : Plus} size={14} />
                <span>
                  {isAdded
                    ? ru.coachAi.chat.therapy.widgets.barriers.addedLabel
                    : ru.coachAi.chat.therapy.widgets.barriers.addLabel}
                </span>
              </span>
            </motion.button>
          )
        })}
      </div>
    </motion.div>
  )
}
