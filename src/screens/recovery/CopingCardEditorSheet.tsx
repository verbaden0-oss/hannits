import { useEffect, useState } from 'react'
import type { CopingCard } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, HABIT_COLORS, HabitIcon, Sheet, habitColor } from '../../design/components'

const COPING_ICONS = [
  'shield-check',
  'heart-handshake',
  'sparkles',
  'waves',
  'wind',
  'sun',
  'leaf',
  'brain',
  'flame',
  'notebook-pen',
] as const

export interface CopingCardEditorSheetProps {
  open: boolean
  card: CopingCard | null
  onClose: () => void
  onBack?: () => void
  onSave: (data: {
    title: string
    trigger: string
    thought: string
    action: string
    color: string
    icon: string
  }) => Promise<void>
}

/** Шторка создания и редактирования Coping-карты. */
export function CopingCardEditorSheet({ open, card, onClose, onBack, onSave }: CopingCardEditorSheetProps) {
  const [title, setTitle] = useState('')
  const [trigger, setTrigger] = useState('')
  const [thought, setThought] = useState('')
  const [action, setAction] = useState('')
  const [color, setColor] = useState<string>('blue')
  const [icon, setIcon] = useState<string>('shield-check')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    if (card) {
      setTitle(card.title)
      setTrigger(card.trigger)
      setThought(card.thought)
      setAction(card.action)
      setColor(card.color)
      setIcon(card.icon)
    } else {
      setTitle('')
      setTrigger('')
      setThought('')
      setAction('')
      setColor('blue')
      setIcon('shield-check')
    }
    setSaving(false)
  }, [open, card])

  const canSave = title.trim().length >= 2 && thought.trim().length >= 3 && action.trim().length >= 2 && !saving

  const submit = async () => {
    if (!canSave) return
    setSaving(true)
    try {
      await onSave({
        title: title.trim(),
        trigger: trigger.trim() || title.trim(),
        thought: thought.trim(),
        action: action.trim(),
        color,
        icon,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onBack={onBack}
      label={card ? ru.plan.recovery.coping.editTitle : ru.plan.recovery.coping.newTitle}
      footer={
        <Button className="w-full" disabled={!canSave} onClick={() => void submit()}>
          {ru.common.save}
        </Button>
      }
    >
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">
          {card ? ru.plan.recovery.coping.editTitle : ru.plan.recovery.coping.newTitle}
        </h2>

        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.coping.titleLabel}</span>
          <input
            className="field bg-background"
            maxLength={60}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={ru.plan.recovery.coping.titlePlaceholder}
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.coping.triggerLabel}</span>
          <textarea
            className="field resize-none bg-background"
            rows={2}
            maxLength={140}
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
            placeholder={ru.plan.recovery.coping.triggerPlaceholder}
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.coping.thoughtLabel}</span>
          <textarea
            className="field resize-none bg-background"
            rows={3}
            maxLength={200}
            value={thought}
            onChange={(e) => setThought(e.target.value)}
            placeholder={ru.plan.recovery.coping.thoughtPlaceholder}
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.coping.actionLabel}</span>
          <textarea
            className="field resize-none bg-background"
            rows={2}
            maxLength={140}
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder={ru.plan.recovery.coping.actionPlaceholder}
          />
        </label>

        <div className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.coping.colorLabel}</span>
          <div className="flex flex-wrap gap-1">
            {HABIT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={[
                  'touch flex size-[var(--stride-touch)] items-center justify-center rounded-full border-2',
                  color === c ? 'border-label' : 'border-transparent',
                ].join(' ')}
              >
                <span className="size-6 rounded-full" style={{ backgroundColor: habitColor(c) }} />
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.coping.iconLabel}</span>
          <div className="flex flex-wrap gap-1">
            {COPING_ICONS.map((ic) => (
              <button
                key={ic}
                type="button"
                aria-label={ic}
                aria-pressed={icon === ic}
                onClick={() => setIcon(ic)}
                className={[
                  'touch flex size-[var(--stride-touch)] items-center justify-center rounded-card border',
                  icon === ic ? 'border-accent bg-accent/10' : 'border-transparent bg-background',
                ].join(' ')}
              >
                <HabitIcon name={ic} color={color} size={32} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  )
}
