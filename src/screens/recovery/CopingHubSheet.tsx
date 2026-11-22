import type { CopingCard } from '../../db/types'
import { ru } from '../../content/ru'
import { Card, Sheet } from '../../design/components'
import { AddCopingTile, CopingCardTile } from './RecoveryTiles'

export interface CopingHubSheetProps {
  open: boolean
  onClose: () => void
  cards: readonly CopingCard[]
  onCreateNew: () => void
  onOpenCard: (card: CopingCard) => void
  onEditCard: (card: CopingCard) => void
  onDeleteCard: (card: CopingCard) => void
}

/**
 * Хаб «Coping-карты»: сверху компактная кнопка создания,
 * ниже — все карточки опоры в виде небольших плиток 2×N.
 */
export function CopingHubSheet({
  open,
  onClose,
  cards,
  onCreateNew,
  onOpenCard,
  onEditCard,
  onDeleteCard,
}: CopingHubSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} fullScreen label={ru.plan.recovery.coping.sectionTitle}>
      <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-title font-bold">{ru.plan.recovery.coping.sectionTitle}</h2>
          <p className="text-caption text-label-secondary">{ru.plan.recovery.coping.hubSubtitle(cards.length)}</p>
        </div>

        <div className="grid grid-cols-2 gap-1">
          <AddCopingTile wide size="mini" onPress={onCreateNew} />
        </div>

        {cards.length === 0 ? (
          <Card padding={2}>
            <p className="text-body text-label-secondary">{ru.plan.recovery.coping.emptyHint}</p>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-1">
            {cards.map((card) => (
              <CopingCardTile
                key={card.id}
                card={card}
                size="compact"
                onOpen={() => onOpenCard(card)}
                onEdit={() => onEditCard(card)}
                onDelete={() => onDeleteCard(card)}
              />
            ))}
          </div>
        )}
      </div>
    </Sheet>
  )
}
