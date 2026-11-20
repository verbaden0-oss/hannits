import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Waves } from 'lucide-react'
import type { HaltKey, PracticeKey } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Chip, Icon, Sheet } from '../../design/components'
import { haltAdvice } from '../../engine/recovery'
import { useRecoveryStore } from '../../state/recovery'
import { useUiStore } from '../../state/ui'

const HALT_KEYS: HaltKey[] = ['hungry', 'angry', 'lonely', 'tired']

export interface SafetyPlanSheetProps {
  open: boolean
  onClose: () => void
  onUrge: () => void
  practiceKey?: Extract<PracticeKey, 'halt' | 'safety'>
}

/** План безопасности: HALT, спокойные шаги и переход в SOS. */
export function SafetyPlanSheet({ open, onClose, onUrge, practiceKey = 'safety' }: SafetyPlanSheetProps) {
  const navigate = useNavigate()
  const [selected, setSelected] = useState<HaltKey[]>([])
  const completePractice = useRecoveryStore((s) => s.completePractice)
  const toast = useUiStore((s) => s.toast)

  useEffect(() => {
    if (open) setSelected([])
  }, [open])

  const advice = haltAdvice(selected)

  return (
    <Sheet open={open} onClose={onClose} label={ru.plan.recovery.safetyTitle}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{ru.plan.recovery.safetyTitle}</h2>
        <p className="text-body text-label-secondary">{ru.plan.recovery.safetyHint}</p>

        <h3 className="mt-1 text-body font-semibold">{ru.plan.recovery.halt.title}</h3>
        <p className="text-caption text-label-secondary">{ru.plan.recovery.halt.hint}</p>
        <div className="flex flex-wrap gap-1">
          {HALT_KEYS.map((key) => (
            <Chip
              key={key}
              selected={selected.includes(key)}
              onClick={() =>
                setSelected((prev) => {
                  const i = prev.indexOf(key)
                  return i === -1 ? [...prev, key] : [...prev.slice(0, i), ...prev.slice(i + 1)]
                })
              }
            >
              {ru.plan.recovery.halt.options[key]}
            </Chip>
          ))}
        </div>
        {advice.length === 0 ? (
          <p className="text-caption text-label-secondary">{ru.plan.recovery.halt.empty}</p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {advice.map((key) => (
              <li key={key} className="text-body">
                {ru.plan.recovery.halt.advice[key]}
              </li>
            ))}
          </ul>
        )}

        <h3 className="mt-1 text-body font-semibold">{ru.plan.recovery.safetyTitle}</h3>
        <ol className="flex list-decimal flex-col gap-0.5 pl-4">
          {ru.plan.recovery.safetySteps.map((step) => (
            <li key={step} className="text-body">
              {step}
            </li>
          ))}
        </ol>

        <Button
          onClick={() => {
            onClose()
            navigate('/sos')
          }}
        >
          <Icon icon={Waves} size={20} />
          {ru.plan.recovery.openSos}
        </Button>
        <Button
          variant="secondary"
          className="bg-background"
          onClick={() => {
            onClose()
            onUrge()
          }}
        >
          {ru.plan.recovery.urge.title}
        </Button>
        <Button
          variant="secondary"
          className="bg-background"
          onClick={() => {
            void completePractice(practiceKey)
              .then(() => {
                toast(ru.plan.recovery.practiceCompletedToast)
                onClose()
              })
              .catch(() => toast(ru.common.saveError))
          }}
        >
          {ru.plan.recovery.completePractice(practiceKey)}
        </Button>
      </div>
    </Sheet>
  )
}
