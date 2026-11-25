import { Pencil, Plus, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import type { CopingCard } from '../../db/types'
import { ru } from '../../content/ru'
import {
  EntityTile,
  HabitIcon,
  Icon,
  habitColor,
  type ActionMenuItem,
} from '../../design/components'
import { haptic } from '../../design/haptics'
import { requestTileAdvice } from '../../state/coachTileAdvice'

export interface CopingHubTileProps {
  count: number
  wide?: boolean
  size?: 'default' | 'compact' | 'mini'
  onOpenHub: () => void
  onCreateNew: () => void
}

/** Компактная плитка-хаб «Coping-карты» на главном экране Опоры. */
export function CopingHubTile({
  count,
  wide = false,
  size = 'compact',
  onOpenHub,
  onCreateNew,
}: CopingHubTileProps) {
  const metaText = ru.plan.recovery.coping.hubMeta(count)
  const items: ActionMenuItem[] = [
    { id: 'open', icon: ShieldCheck, label: ru.plan.recovery.coping.hubOpenAll, onSelect: onOpenHub },
    { id: 'create', icon: Plus, label: ru.plan.recovery.coping.addTileTitle, onSelect: onCreateNew },
  ]

  return (
    <EntityTile
      wide={wide}
      size={size}
      flipped={false}
      color="var(--color-ring-green)"
      label={`${ru.plan.recovery.coping.hubTitle}. ${metaText}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
          <Icon icon={ShieldCheck} size={20} />
        </span>
      }
      title={ru.plan.recovery.coping.hubTitle}
      meta={<span className="truncate text-ring-green-label">{metaText}</span>}
      onPress={() => {
        haptic()
        onOpenHub()
      }}
      menu={{ label: ru.today.tileMore(ru.plan.recovery.coping.hubTitle), items }}
    />
  )
}

export interface CopingCardTileProps {
  card: CopingCard
  wide?: boolean
  size?: 'default' | 'compact' | 'mini'
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}

/** Плитка Coping-карты в стиле привычек: тап открывает карту, «…» — правка или удаление. */
export function CopingCardTile({ card, wide = false, size = 'compact', onOpen, onEdit, onDelete }: CopingCardTileProps) {
  const items: ActionMenuItem[] = [
    { id: 'open', icon: ShieldCheck, label: ru.plan.recovery.coping.openAction, onSelect: onOpen },
    { id: 'edit', icon: Pencil, label: ru.plan.recovery.coping.editAction, onSelect: onEdit },
    { id: 'delete', icon: Trash2, label: ru.plan.recovery.coping.deleteAction, danger: true, dividerBefore: true, onSelect: onDelete },
  ]
  const preview = card.thought || card.trigger
  const advice = {
    fullText: `${card.title}: ${card.thought || card.trigger}`,
    advice: card.action,
    discussPrompt: ru.plan.recovery.coping.coachAdviceDiscussSeed(card.title),
  }
  const adviceTarget = {
    id: card.id,
    kind: 'coping' as const,
    title: card.title,
    details: { action: card.action },
  }

  return (
    <EntityTile
      wide={wide}
      size={size}
      flipped={false}
      color={habitColor(card.color)}
      advice={advice}
      requestAdvice={() => requestTileAdvice(adviceTarget)}
      requestAdviceKey={JSON.stringify(adviceTarget)}
      label={`${card.title}. ${preview}`}
      leading={<HabitIcon name={card.icon} color={card.color} />}
      title={card.title}
      meta={
        <span className="flex min-w-0 items-center gap-0.5 truncate">
          {card.source === 'coach' && <Icon icon={Sparkles} size={12} className="shrink-0 text-accent" />}
          <span className="truncate">{preview}</span>
        </span>
      }
      onPress={() => {
        haptic()
        onOpen()
      }}
      menu={{ label: ru.today.tileMore(card.title), items }}
    />
  )
}

export interface AddCopingTileProps {
  wide?: boolean
  size?: 'default' | 'compact' | 'mini'
  onPress: () => void
}

/** Плитка добавления новой Coping-карты. */
export function AddCopingTile({ wide = false, size = 'mini', onPress }: AddCopingTileProps) {
  return (
    <EntityTile
      wide={wide}
      size={size}
      muted
      flipped={false}
      color="var(--color-accent)"
      label={`${ru.plan.recovery.coping.addTileTitle}. ${ru.plan.recovery.coping.addTileMeta}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={Plus} size={20} />
        </span>
      }
      title={ru.plan.recovery.coping.addTileTitle}
      meta={<span className="truncate text-accent">{ru.plan.recovery.coping.addTileMeta}</span>}
      onPress={() => {
        haptic()
        onPress()
      }}
    />
  )
}
