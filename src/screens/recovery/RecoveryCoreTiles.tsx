import type { ReactNode } from 'react'
import { Compass, HelpCircle, LifeBuoy, Plus } from 'lucide-react'
import {
  EntityTile,
  Icon,
  type ActionMenuItem,
} from '../../design/components'
import { haptic } from '../../design/haptics'
import { ru } from '../../content/ru'
import type { RecoveryView } from '../../state/planView'

/**
 * Сетка плиток «Опоры»: две в ряд, а при крупном шрифте — одна, чтобы длинные названия не резались.
 * Порог считается от размера текста. Широкие плитки (wide) внутрь не кладём: им нужны ровно две колонки.
 */
export function TileGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(calc(var(--stride-text-body)*8.5),1fr))] gap-1 tracking-tight">
      {children}
    </div>
  )
}

export interface EnableRecoveryTileProps {
  onEnable: () => void
}

/** Строка включения личного плана поддержки (когда трекер ещё не активирован). */
export function EnableRecoveryTile({ onEnable }: EnableRecoveryTileProps) {
  return (
    <EntityTile
      flipped={false}
      size="mini"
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
  onAction: () => void
  onExplain: () => void
  onAddStepTask?: () => void
}

/** Плитка динамической рекомендации движка восстановления. */
export function NextStepTile({ view, onAction, onExplain, onAddStepTask }: NextStepTileProps) {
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
      color="var(--color-accent)"
      label={`${title}. ${actionText}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={Compass} size={20} />
        </span>
      }
      title={title}
      meta={<span className="line-clamp-2 text-accent">{actionText}</span>}
      onPress={() => {
        haptic()
        onAction()
      }}
      menu={{ label: ru.today.tileMore(ru.plan.recovery.tile.nextStepMore), items }}
    />
  )
}
