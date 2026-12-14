import { useEffect, useRef } from 'react'
import { Pause } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Icon } from '../../design/components'
import { useSwipeBack } from '../../design/navigation'
import { useUiStore } from '../../state/ui'
import { useUrgeSave } from '../recovery/useUrgeSave'
import { BreathingOrb, OrbSpace } from './BreathingOrb'

interface SosResultProps {
  urge: string
  intensity: number
  emotion: string
  onSaved: () => void
  onRepeat: () => void
  onClose: () => void
}

/** Окончание паузы ничего не говорит об исходе тяги. Запись всегда по выбору человека. */
export function SosResult({ urge, intensity, emotion, onSaved, onRepeat, onClose }: SosResultProps) {
  const copy = ru.plan.recovery.urge
  const toast = useUiStore((s) => s.toast)
  const { save, status, busy } = useUrgeSave()
  const heading = useRef<HTMLHeadingElement>(null)
  useSwipeBack(busy ? null : undefined)
  useEffect(() => { heading.current?.focus() }, [])

  const submit = async () => {
    if (await save(urge, intensity, emotion)) {
      toast(copy.saved)
      onSaved()
    }
  }

  return (
    <>
      <OrbSpace size="var(--stride-dial-size)">
        <BreathingOrb still={0.8}>
          <Icon icon={Pause} size={32} />
        </BreathingOrb>
      </OrbSpace>
      <div className="flex flex-col gap-0.5 text-center">
        <h2 ref={heading} tabIndex={-1} className="text-title font-bold">{ru.sos.doneTitle}</h2>
        <p className="text-body text-label-secondary">{ru.sos.doneHint}</p>
      </div>
      {status === 'failed' && (
        <div className="flex min-w-0 flex-col gap-0.5 rounded-card bg-card p-1.5 text-body [overflow-wrap:anywhere]">
          <p role="alert" className="font-semibold text-danger">{copy.saveFailed}</p>
          {urge.trim() && <p>{urge}</p>}
          {emotion.trim() && <p>{emotion}</p>}
          <p className="text-caption text-label-secondary">{copy.intensity} · {copy.value(intensity)}</p>
        </div>
      )}
      <div className="flex flex-col gap-1 pb-[env(safe-area-inset-bottom)]">
        <Button disabled={busy} aria-busy={busy} onClick={() => void submit()}>
          {busy ? copy.saving : status === 'failed' ? copy.retrySave : ru.sos.finish}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onRepeat}>{ru.sos.repeat}</Button>
        <Button variant="ghost" disabled={busy} aria-describedby="sos-close-destination" onClick={onClose}>
          {ru.sos.closeWithoutSaving}
        </Button>
        <p id="sos-close-destination" className="text-center text-caption text-label-secondary">{ru.sos.closeDestination}</p>
      </div>
    </>
  )
}
