import { Scale } from 'lucide-react'
import { ru } from '../../content/ru'
import { EntityTile, Icon } from '../../design/components'
import { haptic } from '../../design/haptics'

export function LogicTrainerTile({
  onOpen,
  completedRounds,
}: {
  onOpen: () => void
  completedRounds: number
}) {
  const copy = ru.logic
  const meta = copy.tileMeta(completedRounds)
  return (
    <EntityTile
      flipped={false}
      color="var(--color-ring-green)"
      label={`${copy.tileTitle}. ${meta}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
          <Icon icon={Scale} size={20} />
        </span>
      }
      title={copy.tileTitle}
      meta={<span className="line-clamp-2">{ru.plan.recovery.tile.trainerLogicMeta(completedRounds)}</span>}
      onPress={() => {
        haptic()
        onOpen()
      }}
    />
  )
}
