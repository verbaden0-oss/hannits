import type { RecoveryPlan } from '../../db/types'
import { ru } from '../../content/ru'
import { Screen } from '../../design/components'
import { ChatButton } from '../shell/ChatButton'
import { ProfileButton } from '../shell/ProfileButton'
import { LapseReviewSheet } from './LapseReviewSheet'
import { MoodTracker } from './MoodTracker'
import { QuickUrgeSheet } from './QuickUrgeSheet'
import { SafetyPlanSheet } from './SafetyPlanSheet'
import { ThoughtRecordSheet } from './ThoughtRecordSheet'
import { EnableRecoveryTile, SosTile } from './RecoveryTiles'

export interface RecoverySetupViewProps {
  plan: RecoveryPlan
  safetyOpen: boolean
  urgeOpen: boolean
  lapseOpen: boolean
  thoughtOpen: boolean
  safetyPracticeKey: 'halt' | 'safety'
  onOpenSos: () => void
  onEnable: () => void
  onOpenUrge: () => void
  onCloseSafety: () => void
  onCloseUrge: () => void
  onCloseLapse: () => void
  onCloseThought: () => void
}

/** First-run view while recovery tracking is disabled. */
export function RecoverySetupView({
  plan,
  safetyOpen,
  urgeOpen,
  lapseOpen,
  thoughtOpen,
  safetyPracticeKey,
  onOpenSos,
  onEnable,
  onOpenUrge,
  onCloseSafety,
  onCloseUrge,
  onCloseLapse,
  onCloseThought,
}: RecoverySetupViewProps) {
  return (
    <Screen
      title={ru.plan.recovery.title}
      subtitle={ru.plan.recovery.subtitle}
      leading={<ProfileButton />}
      trailing={<ChatButton />}
      tabbed
    >
      <div className="grid grid-cols-2 gap-1">
        <SosTile
          supportName={plan.supportContact?.name}
          supportPhone={plan.supportContact?.phone}
          onOpenSos={onOpenSos}
          onRecordUrge={onOpenUrge}
        />
        <EnableRecoveryTile onEnable={onEnable} />
      </div>
      <MoodTracker />
      <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.intro}</p>
      <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>

      <SafetyPlanSheet
        open={safetyOpen}
        onClose={onCloseSafety}
        onUrge={onOpenUrge}
        practiceKey={safetyPracticeKey}
      />
      <QuickUrgeSheet open={urgeOpen} onClose={onCloseUrge} />
      <LapseReviewSheet open={lapseOpen} onClose={onCloseLapse} />
      <ThoughtRecordSheet open={thoughtOpen} onClose={onCloseThought} />
    </Screen>
  )
}
