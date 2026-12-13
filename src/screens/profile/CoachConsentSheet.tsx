import { Server, ShieldCheck, Sliders } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon, Sheet } from '../../design/components'

export interface CoachConsentSheetProps {
  open: boolean
  /** Доступ к заметкам уже разрешён: текст согласия говорит об этом прямо. */
  notesOn: boolean
  onClose: () => void
  onAccept: () => void
}

export function CoachConsentSheet({ open, notesOn, onClose, onAccept }: CoachConsentSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} label={ru.coachAi.consent.title}>
      <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
        <div className="flex flex-col gap-1">
          <h2 className="text-title font-bold">{ru.coachAi.consent.title}</h2>
          <p className="text-body text-label-secondary">{ru.coachAi.consent.description}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Card padding={1} className="flex items-start gap-1.5">
            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
              <Icon icon={ShieldCheck} size={20} />
            </span>
            <div className="flex flex-col">
              <span className="text-body font-semibold">{ru.coachAi.consent.factsTitle}</span>
              <span className="text-caption text-label-secondary">{ru.coachAi.consent.facts(notesOn)}</span>
            </div>
          </Card>

          <Card padding={1} className="flex items-start gap-1.5">
            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
              <Icon icon={Server} size={20} />
            </span>
            <div className="flex flex-col">
              <span className="text-body font-semibold">{ru.coachAi.consent.providerTitle}</span>
              <span className="text-caption text-label-secondary">{ru.coachAi.consent.provider}</span>
            </div>
          </Card>

          <Card padding={1} className="flex items-start gap-1.5">
            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
              <Icon icon={Sliders} size={20} />
            </span>
            <div className="flex flex-col">
              <span className="text-body font-semibold">{ru.coachAi.consent.controlTitle}</span>
              <span className="text-caption text-label-secondary">{ru.coachAi.consent.control}</span>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-1 pt-1">
          <Button onClick={onAccept}>{ru.coachAi.consent.accept}</Button>
          <Button variant="ghost" onClick={onClose}>
            {ru.coachAi.consent.cancel}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
