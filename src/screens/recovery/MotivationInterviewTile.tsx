import { HeartHandshake } from 'lucide-react'
import { ru } from '../../content/ru'
import type { MotivationProgress } from '../../engine/motivationInterview'
import { EntityTile, Icon } from '../../design/components'
import { haptic } from '../../design/haptics'

export function MotivationInterviewTile({
  progress,
  onOpen,
}: {
  progress: MotivationProgress
  onOpen: () => void
}) {
  const copy = ru.motivation
  const meta = copy.tileMeta(progress.sessionCount, progress.latest)
  return (
    <EntityTile
      size="compact"
      flipped={false}
      color="var(--color-accent)"
      label={`${copy.tileTitle}. ${meta}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={HeartHandshake} size={20} />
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
