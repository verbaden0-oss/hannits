import type { RecoveryPlan } from '../../db/types'
import { ru } from '../../content/ru'
import { Screen } from '../../design/components'
import { AddButton } from '../shell/AddButton'
import { ChatButton } from '../shell/ChatButton'
import { ProfileButton } from '../shell/ProfileButton'
import { MoodTracker } from './MoodTracker'
import { RecoveryHero } from './RecoveryHero'
import { EnableRecoveryTile } from './RecoveryTiles'

export interface RecoverySetupViewProps {
  plan: RecoveryPlan
  onOpenSos: () => void
  onEnable: () => void
  onOpenUrge: () => void
}

/** First-run view while recovery tracking is disabled. */
export function RecoverySetupView({
  plan,
  onOpenSos,
  onEnable,
  onOpenUrge,
}: RecoverySetupViewProps) {
  return (
    <Screen
      title={ru.plan.recovery.title}
      subtitle={ru.plan.recovery.subtitle}
      leading={<ProfileButton />}
      trailing={
        <div className="flex items-center">
          <ChatButton />
          <AddButton />
        </div>
      }
      tabbed
    >
      <RecoveryHero
        resilience={null}
        supportName={plan.supportContact?.name}
        supportPhone={plan.supportContact?.phone}
        onOpenSos={onOpenSos}
        onRecordUrge={onOpenUrge}
      />
      <EnableRecoveryTile onEnable={onEnable} />
      <MoodTracker />
      <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.intro}</p>
      <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>
    </Screen>
  )
}
