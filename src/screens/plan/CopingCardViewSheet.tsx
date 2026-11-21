import { CalendarCheck, Pencil, Sparkles } from 'lucide-react'
import type { CopingCard } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Card, HabitIcon, Icon, Sheet } from '../../design/components'

export interface CopingCardViewSheetProps {
  open: boolean
  card: CopingCard | null
  onClose: () => void
  onEdit: (card: CopingCard) => void
  onAddTask: (card: CopingCard) => void
}

/** Полноэкранный просмотр Coping-карты: быстрая точка опоры в трудный момент. */
export function CopingCardViewSheet({ open, card, onClose, onEdit, onAddTask }: CopingCardViewSheetProps) {
  return (
    <Sheet
      open={open && card !== null}
      onClose={onClose}
      fullScreen
      label={card?.title ?? ru.plan.recovery.coping.sectionTitle}
      footer={
        card ? (
          <div className="flex flex-col gap-1">
            <Button className="w-full" onClick={() => onAddTask(card)}>
              <Icon icon={CalendarCheck} size={18} />
              {ru.plan.recovery.coping.addTaskAction}
            </Button>
            <div className="flex gap-1">
              <Button variant="secondary" className="min-w-0 flex-1" onClick={() => onEdit(card)}>
                <Icon icon={Pencil} size={16} />
                {ru.plan.recovery.coping.editAction}
              </Button>
              <Button variant="ghost" className="min-w-0 flex-1" onClick={onClose}>
                {ru.common.close}
              </Button>
            </div>
          </div>
        ) : undefined
      }
    >
      {card && (
        <div className="flex flex-1 flex-col gap-2 px-2 pb-3 pt-1">
          <div className="flex items-start gap-1.5">
            <HabitIcon name={card.icon} color={card.color} size={48} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              {card.source === 'coach' && (
                <span className="inline-flex w-fit items-center gap-0.5 rounded-full bg-accent/12 px-1.5 py-0.5 text-caption font-semibold text-accent">
                  <Icon icon={Sparkles} size={12} />
                  <span>{ru.plan.recovery.coping.coachBadge}</span>
                </span>
              )}
              <h2 className="text-large-title font-bold leading-tight text-label">{card.title}</h2>
            </div>
          </div>

          <Card padding={2} className="flex flex-col gap-0.5 bg-background">
            <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">
              {ru.plan.recovery.coping.viewTriggerTitle}
            </span>
            <p className="text-body leading-relaxed text-label">{card.trigger}</p>
          </Card>

          <Card padding={2} className="flex flex-col gap-1 border border-accent/25 bg-accent/5">
            <span className="text-caption font-semibold uppercase tracking-wide text-accent">
              {ru.plan.recovery.coping.viewThoughtTitle}
            </span>
            <p className="text-title font-semibold leading-snug text-label">{card.thought}</p>
          </Card>

          <Card padding={2} className="flex flex-col gap-0.5 bg-background">
            <span className="text-caption font-semibold uppercase tracking-wide text-ring-green-label">
              {ru.plan.recovery.coping.viewActionTitle}
            </span>
            <p className="text-body font-medium leading-relaxed text-label">{card.action}</p>
          </Card>
        </div>
      )}
    </Sheet>
  )
}
