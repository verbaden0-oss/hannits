import { useEffect, useState } from 'react'
import { ru } from '../../content/ru'
import { Button, Sheet, Slider } from '../../design/components'
import { openChatSheet } from '../../design/navigation'
import { detectCrisis } from '../../engine/coach/crisis'
import { useRecoveryStore } from '../../state/recovery'
import { useUiStore } from '../../state/ui'
import { CrisisCard } from './CrisisCard'
import { useUrgeSave } from './useUrgeSave'

export interface QuickUrgeSheetProps {
  open: boolean
  onClose: () => void
}

/** Быстрый замер тяги: сила, что тянет и что под этим. Запись попадает в журнал тяги. */
export function QuickUrgeSheet({ open, onClose }: QuickUrgeSheetProps) {
  const copy = ru.plan.recovery.urge
  const { save, reset, status, busy } = useUrgeSave()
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
    reset()
  }, [open, reset])

  const submit = async (withChat: boolean) => {
    const what = urge.trim()
    if (!what || busy) return
    const crisis = detectCrisis(`${what} ${emotion.trim()}`, ru.coachAi.lexicon.crisis)
    setCrisisActive(crisis)
    if (!(await save(what, intensity, emotion))) return
    toast(copy.saved)
    if (crisis) return
    onClose()
    if (withChat) openChatSheet({ mode: 'urge_surfing', prompt: copy.chatPrompt(intensity, what) })
  }

  return (
    <Sheet open={open} onClose={() => { if (status !== 'saving') onClose() }} label={copy.title}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-1.5">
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
            className="field"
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
            className="field"
            value={emotion}
            onChange={(e) => setEmotion(e.target.value)}
            placeholder={ru.plan.recovery.urge.emotionPlaceholder}
            aria-label={ru.plan.recovery.urge.emotionLabel}
          />
        </label>
        </fieldset>
        {crisisActive && <CrisisCard supportContact={supportContact} onClose={status === 'saved' ? onClose : undefined} />}
        {status === 'failed' && <p role="alert" className="text-body text-danger">{copy.saveFailed}</p>}
        {status !== 'saved' && (
          <div className="flex flex-col gap-1">
            <Button onClick={() => void submit(false)} disabled={busy || !urge.trim()} aria-busy={busy}>
              {busy ? copy.saving : status === 'failed' ? copy.retrySave : copy.save}
            </Button>
            <Button variant="secondary" onClick={() => void submit(true)} disabled={busy || !urge.trim()}>
              {copy.saveAndChat}
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  )
}
