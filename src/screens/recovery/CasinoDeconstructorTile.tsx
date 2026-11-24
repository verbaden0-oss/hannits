import { ScanEye } from 'lucide-react'
import { ru } from '../../content/ru'
import { EntityTile, Icon } from '../../design/components'
import { haptic } from '../../design/haptics'

export function CasinoDeconstructorTile({
  onOpen,
  completedRounds,
}: {
  onOpen: () => void
  completedRounds: number
}) {
  const copy = ru.casino
  const meta = copy.tileMeta(completedRounds)
  return (
    <EntityTile
      size="compact"
      flipped={false}
      color="var(--color-ring-red)"
      label={`${copy.tileTitle}. ${meta}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-red/15 text-ring-red-label">
          <Icon icon={ScanEye} size={20} />
        </span>
      }
      title={copy.tileTitle}
      meta={<span className="line-clamp-2">{meta}</span>}
      onPress={() => {
        haptic()
        onOpen()
      }}
    />
  )
}
