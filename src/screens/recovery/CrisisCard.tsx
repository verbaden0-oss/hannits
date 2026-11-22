import { HeartHandshake, Phone, ShieldAlert, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Icon } from '../../design/components'
import type { SupportContact } from '../../db/types'

export interface CrisisCardProps {
  supportContact?: SupportContact | null
  onClose?: () => void
}

/**
 * Кризисная карточка: появляется при обнаружении суицидальных мыслей
 * или выраженной потребности в экстренной психологической помощи.
 * Сетевой запрос к DeepSeek при этом блокируется.
 */
export function CrisisCard({ supportContact, onClose }: CrisisCardProps) {
  return (
    <Card padding={2} className="border-danger/30 bg-danger/10 flex flex-col gap-1.5">
      <div className="flex items-start justify-between gap-1">
        <div className="flex items-center gap-1 text-danger">
          <Icon icon={ShieldAlert} size={22} />
          <h3 className="text-body font-bold text-danger">{ru.coachAi.crisis.title}</h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={ru.common.cancel}
            className="touch flex items-center justify-center text-label-secondary"
          >
            <Icon icon={X} size={18} />
          </button>
        )}
      </div>

      <p className="text-body text-label">{ru.coachAi.crisis.description}</p>

      <div className="flex flex-col gap-1">
        {supportContact?.phone && (
          <a
            href={`tel:${supportContact.phone.replace(/[^\d+]/g, '')}`}
            className="touch flex items-center justify-between rounded-field bg-card px-1.5 py-1 text-accent shadow-sm"
          >
            <div className="flex items-center gap-1 font-semibold">
              <Icon icon={HeartHandshake} size={20} />
              <span>{ru.coachAi.crisis.callContact(supportContact.name)}</span>
            </div>
            <span className="text-caption text-label-secondary">{supportContact.phone}</span>
          </a>
        )}

        <a
          href={`tel:88002000122`}
          className="touch flex items-center justify-between rounded-field bg-card px-1.5 py-1 text-label shadow-sm"
        >
          <div className="flex flex-col">
            <span className="text-body font-semibold">{ru.coachAi.crisis.helplineTitle}</span>
            <span className="text-caption text-label-secondary">{ru.coachAi.crisis.helplinePhone}</span>
          </div>
          <Icon icon={Phone} size={18} className="text-accent" />
        </a>

        <a
          href={`tel:112`}
          className="touch flex items-center justify-between rounded-field bg-card px-1.5 py-1 text-label shadow-sm"
        >
          <div className="flex flex-col">
            <span className="text-body font-semibold">{ru.coachAi.crisis.emergencyTitle}</span>
            <span className="text-caption text-label-secondary">{ru.coachAi.crisis.emergencyPhone}</span>
          </div>
          <Icon icon={Phone} size={18} className="text-danger" />
        </a>
      </div>
    </Card>
  )
}
