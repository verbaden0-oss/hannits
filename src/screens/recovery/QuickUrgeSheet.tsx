import { useEffect, useState } from 'react'
import { ru } from '../../content/ru'
import { Button, Sheet, Slider } from '../../design/components'
import { openChatSheet } from '../../design/navigation'
import { detectCrisis } from '../../engine/coach/crisis'
import { today } from '../../engine/dates'
import { useRecoveryStore } from '../../state/recovery'
import { addUrge } from '../../state/urges'
import { useUiStore } from '../../state/ui'
import { CrisisCard } from './CrisisCard'

export interface QuickUrgeSheetProps {
  open: boolean
  onClose: () => void
}

/** Быстрый замер тяги: сила, что тянет и что под этим. Запись попадает в журнал тяги. */
export function QuickUrgeSheet({ open, onClose }: QuickUrgeSheetProps) {
  const refreshUrges = useRecoveryStore((s) => s.refreshUrges)
  const supportContact = useRecoveryStore((s) => s.plan.supportContact)
  const toast = useUiStore((s) => s.toast)
  const [intensity, setIntensity] = useState(5)
  const [urge, setUrge] = useState('')
  const [emotion, setEmotion] = useState('')
  const [crisisActive, setCrisisActive] = useState(false)

  useEffect(() => {
    if (!open) return
    setIntensity(5)
    setUrge('')
    setEmotion('')
    setCrisisActive(false)
  }, [open])

  const save = async () => {
    const what = urge.trim()
    if (!what) return
    const em = emotion.trim() || null
    await addUrge({ date: today(), urge: what, intensity, emotion: em })
    refreshUrges()
    if (detectCrisis([what, em ?? ''].join(' '), ru.coachAi.lexicon.crisis)) {
      setCrisisActive(true)
      return
    }
    toast(ru.plan.recovery.urge.saved)
    onClose()
  }

  const saveAndChat = async () => {
    const what = urge.trim()
    if (!what) return
    const em = emotion.trim() || null
    await addUrge({ date: today(), urge: what, intensity, emotion: em })
    refreshUrges()
    if (detectCrisis([what, em ?? ''].join(' '), ru.coachAi.lexicon.crisis)) {
      setCrisisActive(true)
      return
    }
    toast(ru.plan.recovery.urge.saved)
    onClose()
    openChatSheet({
      mode: 'urge_surfing',
      prompt: ru.plan.recovery.urge.chatPrompt(intensity, what),
    })
  }

  return (
    <Sheet open={open} onClose={onClose} label={ru.plan.recovery.urge.title}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{ru.plan.recovery.urge.title}</h2>
        <p className="text-body text-label-secondary">{ru.plan.recovery.urge.hint}</p>
        <Slider
          value={intensity}
          min={1}
          max={10}
          onChange={setIntensity}
          label={ru.plan.recovery.urge.intensity}
          valueText={ru.plan.recovery.urge.value(intensity)}
          minLabel="1"
          maxLabel="10"
        />
        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.urge.whatLabel}</span>
          <input
            className="field bg-background"
            value={urge}
            onChange={(e) => setUrge(e.target.value)}
            placeholder={ru.plan.recovery.urge.whatPlaceholder}
            aria-label={ru.plan.recovery.urge.whatLabel}
            autoFocus
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.urge.emotionLabel}</span>
          <input
            className="field bg-background"
            value={emotion}
            onChange={(e) => setEmotion(e.target.value)}
            placeholder={ru.plan.recovery.urge.emotionPlaceholder}
            aria-label={ru.plan.recovery.urge.emotionLabel}
          />
        </label>
        {crisisActive && <CrisisCard supportContact={supportContact} onClose={() => setCrisisActive(false)} />}
        <div className="flex flex-col gap-1">
          <Button onClick={() => void save()} disabled={!urge.trim()}>
            {ru.plan.recovery.urge.save}
          </Button>
          <Button variant="secondary" onClick={() => void saveAndChat()} disabled={!urge.trim()}>
            {ru.plan.recovery.urge.saveAndChat}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
