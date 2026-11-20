import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Phone, Waves } from 'lucide-react'
import type { HaltKey } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Chip, Icon, Sheet } from '../../design/components'
import { haltAdvice } from '../../engine/recovery'
import { useRecoveryStore } from '../../state/recovery'

const HALT_KEYS: HaltKey[] = ['hungry', 'angry', 'lonely', 'tired']

export interface SafetyPlanSheetProps {
  open: boolean
  onClose: () => void
  onUrge: () => void
}

/** План безопасности: HALT, шаги, контакты и экстренный номер. */
export function SafetyPlanSheet({ open, onClose, onUrge }: SafetyPlanSheetProps) {
  const navigate = useNavigate()
  const plan = useRecoveryStore((s) => s.plan)
  const [selected, setSelected] = useState<HaltKey[]>([])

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

        {plan.supportContacts.length > 0 && (
          <ul className="flex flex-col">
            {plan.supportContacts.map((contact) => (
              <li key={contact.id} className="row-separator-icon">
                <a href={`tel:${contact.phone}`} className="touch flex items-center gap-1 py-1 text-body text-accent">
                  <Icon icon={Phone} size={18} />
                  <span className="flex-1">{contact.name}</span>
                  <span className="text-caption text-label-secondary">{ru.plan.recovery.roles[contact.role]}</span>
                </a>
              </li>
            ))}
          </ul>
        )}

        {plan.emergencyNumber && (
          <a href={`tel:${plan.emergencyNumber}`} className="touch flex items-center justify-center gap-1 rounded-button bg-danger/15 py-2 text-body font-semibold text-danger">
            <Icon icon={Phone} size={18} />
            {ru.plan.recovery.emergency}: {plan.emergencyNumber}
          </a>
        )}
        <p className="text-caption text-label-secondary">{ru.plan.recovery.crisis}</p>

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
      </div>
    </Sheet>
  )
}
