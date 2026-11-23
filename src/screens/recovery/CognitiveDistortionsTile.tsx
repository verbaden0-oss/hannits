import { Brain } from 'lucide-react'
import { ru } from '../../content/ru'
import { EntityTile, Icon } from '../../design/components'
import { haptic } from '../../design/haptics'

export function CognitiveDistortionsTile({
  onOpen,
  completedRounds,
}: {
  onOpen: () => void
  completedRounds: number
}) {
  const copy = ru.coachAi.distortionsSheet
  const meta = copy.tileMeta(completedRounds)
  return (
    <EntityTile
      size="compact"
      flipped={false}
      color="var(--color-accent)"
      label={`${copy.tileTitle}. ${meta}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={Brain} size={20} />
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
