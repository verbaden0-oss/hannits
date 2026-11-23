import { Compass, HelpCircle, LifeBuoy, Phone, Plus, Settings, Waves } from 'lucide-react'
import {
  EntityTile,
  Icon,
  type ActionMenuItem,
} from '../../design/components'
import { haptic } from '../../design/haptics'
import { ru } from '../../content/ru'
import type { RecoveryView } from '../../state/planView'

export interface SosTileProps {
  supportPhone?: string | null
  supportName?: string | null
  size?: 'default' | 'compact' | 'mini'
  onOpenSos: () => void
  onRecordUrge?: () => void
  onOpenSettings?: () => void
}

/** Широкая плитка SOS — всегда первая, 1 тап открывает «Серфинг тяги». */
export function SosTile({
  supportPhone,
  supportName,
  size = 'mini',
  onOpenSos,
  onRecordUrge,
  onOpenSettings,
}: SosTileProps) {
  const items: ActionMenuItem[] = []
  if (onRecordUrge) {
    items.push({ id: 'urge', icon: Waves, label: ru.plan.recovery.tile.sosRecordUrge, onSelect: onRecordUrge })
  }
  if (supportPhone && supportName) {
    items.push({
      id: 'call',
      icon: Phone,
      label: ru.plan.recovery.tile.sosCallContact(supportName),
      onSelect: () => {
        window.location.href = `tel:${supportPhone}`
      },
    })
  }
  if (onOpenSettings) {
    items.push({ id: 'settings', icon: Settings, label: ru.plan.recovery.editPlan, onSelect: onOpenSettings })
  }

  return (
    <EntityTile
      flipped={false}
      wide
      size={size}
      color="var(--color-ring-blue)"
      label={`${ru.plan.recovery.sosTitle}. ${ru.plan.recovery.sosHint}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
          <Icon icon={Waves} size={20} />
        </span>
      }
      title={ru.plan.recovery.sosTitle}
      meta={<span className="truncate text-ring-blue-label">{ru.plan.recovery.tile.sosMeta}</span>}
      onPress={() => {
        haptic()
        onOpenSos()
      }}
      menu={items.length > 0 ? { label: ru.today.tileMore(ru.plan.recovery.sosTitle), items } : undefined}
    />
  )
}

export interface EnableRecoveryTileProps {
  onEnable: () => void
}

/** Широкая плитка включения личного плана поддержки (когда трекер ещё не активирован). */
export function EnableRecoveryTile({ onEnable }: EnableRecoveryTileProps) {
  return (
    <EntityTile
      flipped={false}
      wide
      color="var(--color-accent)"
      label={`${ru.plan.recovery.enableTitle}. ${ru.plan.recovery.enable}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={LifeBuoy} size={20} />
        </span>
      }
      title={ru.plan.recovery.enable}
      meta={<span className="truncate">{ru.plan.recovery.tile.enableTileMeta}</span>}
      onPress={() => {
        haptic()
        onEnable()
      }}
    />
  )
}

export interface NextStepTileProps {
  view: RecoveryView
  size?: 'default' | 'compact' | 'mini'
  onAction: () => void
  onExplain: () => void
  onAddStepTask?: () => void
}

/** Плитка динамической рекомендации движка восстановления. */
export function NextStepTile({ view, size = 'compact', onAction, onExplain, onAddStepTask }: NextStepTileProps) {
  const { key } = view.recommendation
  const title = ru.plan.recovery.recommendation.title[key]
  const actionText = ru.plan.recovery.recommendation.action[key]
  const items: ActionMenuItem[] = [
    { id: 'why', icon: HelpCircle, label: ru.plan.recovery.tile.nextStepWhy, onSelect: onExplain },
  ]
  if (onAddStepTask) {
    items.push({ id: 'add-task', icon: Plus, label: ru.plan.recovery.tile.nextStepAddTask, onSelect: onAddStepTask })
  }

  return (
    <EntityTile
      flipped={false}
      size={size}
      color="var(--color-accent)"
      label={`${title}. ${actionText}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={Compass} size={20} />
        </span>
      }
      title={title}
      meta={<span className="truncate text-accent">{actionText}</span>}
      onPress={() => {
        haptic()
        onAction()
      }}
      menu={{ label: ru.today.tileMore(ru.plan.recovery.tile.nextStepMore), items }}
    />
  )
}
