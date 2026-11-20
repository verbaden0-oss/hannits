import { useEffect, useState } from 'react'
import { ru } from '../../content/ru'
import { Button, Sheet } from '../../design/components'
import { today } from '../../engine/dates'
import { useRecoveryStore } from '../../state/recovery'
import { useUiStore } from '../../state/ui'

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
  const toast = useUiStore((s) => s.toast)
  const [fields, setFields] = useState(EMPTY)

  useEffect(() => {
    if (open) setFields(EMPTY)
  }, [open])

  const set = (key: keyof typeof EMPTY) => (value: string) => setFields((prev) => ({ ...prev, [key]: value }))

  const save = async () => {
    if (!fields.situation.trim() && !fields.automaticThought.trim()) return
    try {
      await saveThought({ date: today(), ...fields, situation: fields.situation.trim(), automaticThought: fields.automaticThought.trim() })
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

  return (
    <Sheet open={open} onClose={onClose} label={ru.plan.recovery.thought.title}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{ru.plan.recovery.thought.title}</h2>
        <p className="text-body text-label-secondary">{ru.plan.recovery.thought.intro}</p>
        {field('situation', ru.plan.recovery.thought.situation)}
        {field('automaticThought', ru.plan.recovery.thought.automatic)}
        {field('emotions', ru.plan.recovery.thought.emotions)}
        {field('evidenceFor', ru.plan.recovery.thought.evidenceFor, 3)}
        {field('evidenceAgainst', ru.plan.recovery.thought.evidenceAgainst, 3)}
        {field('balancedThought', ru.plan.recovery.thought.balanced, 3)}
        {field('action', ru.plan.recovery.thought.action)}
        <Button className="mt-1" onClick={() => void save()} disabled={!fields.situation.trim() && !fields.automaticThought.trim()}>
          {ru.plan.recovery.thought.save}
        </Button>
      </div>
    </Sheet>
  )
}
