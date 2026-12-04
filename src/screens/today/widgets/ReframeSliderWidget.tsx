import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Sparkles } from 'lucide-react'
import { ru } from '../../../content/ru'
import { Button, Icon, Slider } from '../../../design/components'
import { haptic } from '../../../design/haptics'
import { useMotion } from '../../../design/motion'
import type { BridgeAction, ChatWidgetSpec } from '../../../engine/coach/bridges'

type Spec = Extract<ChatWidgetSpec, { kind: 'reframe_slider' }>

export interface ReframeSliderWidgetProps {
  spec: Spec
  onApplyAction: (action: BridgeAction) => Promise<boolean>
}

export function ReframeSliderWidget({ spec, onApplyAction }: ReframeSliderWidgetProps) {
  const m = useMotion()
  const [beforePct, setBeforePct] = useState(spec.initialConviction)
  const [afterPct, setAfterPct] = useState(Math.max(15, spec.initialConviction - 35))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const drop = Math.max(0, beforePct - afterPct)
  const domainLabel = ru.coachAi.chat.therapy.grcsDomains[spec.grcsDomain]

  const handleSave = async () => {
    if (saving || saved) return
    setSaving(true)
    const ok = await onApplyAction({
      kind: 'save_thought_record',
      situation: spec.situation || spec.automaticThought,
      automaticThought: spec.automaticThought,
      emotions: spec.emotions,
      distortions: spec.distortions,
      grcsDomain: spec.grcsDomain,
      balancedThought: spec.balancedThought,
      action: spec.action,
      convictionBefore: beforePct,
      convictionAfter: afterPct,
    })
    setSaving(false)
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
      className="surface flex flex-col gap-1.5 rounded-card border border-accent/20 p-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex items-center gap-0.5 rounded-full bg-accent/15 px-1.5 py-0.5 text-tab-label font-semibold text-accent">
          <Icon icon={Sparkles} size={12} />
          <span>{ru.coachAi.chat.therapy.widgets.reframe.badge}</span>
        </span>
        <span className="rounded-full bg-fill px-1.5 py-0.5 text-tab-label font-medium text-label-secondary">
          {domainLabel}
        </span>
      </div>

      <div className="flex flex-col gap-0.5 text-caption">
        <span className="font-semibold text-label-secondary">{ru.coachAi.chat.therapy.widgets.reframe.autoLabel}</span>
        <p className="text-body font-medium leading-snug text-label">{spec.automaticThought}</p>
      </div>

      <div className="flex flex-col gap-0.5 rounded-card bg-fill/60 p-1.5 text-caption">
        <span className="font-semibold text-accent">{ru.coachAi.chat.therapy.widgets.reframe.balancedLabel}</span>
        <p className="text-body leading-snug text-label">{spec.balancedThought}</p>
      </div>

      <div className="flex flex-col gap-1 pt-0.5">
        {!saved && (
          <>
            <Slider
              min={0}
              max={100}
              step={5}
              value={beforePct}
              onChange={setBeforePct}
              label={ru.coachAi.chat.therapy.widgets.reframe.beforeSlider(beforePct)}
              valueText={`${beforePct}%`}
            />
            <Slider
              min={0}
              max={100}
              step={5}
              value={afterPct}
              onChange={setAfterPct}
              label={ru.coachAi.chat.therapy.widgets.reframe.afterSlider(afterPct)}
              valueText={`${afterPct}%`}
            />
          </>
        )}
        {drop > 0 && (
          <span className="text-caption font-semibold text-ring-green-label">
            {ru.coachAi.chat.therapy.widgets.reframe.deltaGood(drop)}
          </span>
        )}
      </div>

      {saved ? (
        <div className="inline-flex items-center gap-1 self-start rounded-full bg-ring-green/15 px-2 py-1 text-caption font-semibold text-ring-green-label">
          <Icon icon={Check} size={14} />
          <span>{ru.coachAi.chat.therapy.widgets.reframe.savedDone}</span>
        </div>
      ) : (
        <Button disabled={saving} onClick={() => void handleSave()}>
          {ru.coachAi.chat.therapy.widgets.reframe.saveButton}
        </Button>
      )}
    </motion.div>
  )
}
