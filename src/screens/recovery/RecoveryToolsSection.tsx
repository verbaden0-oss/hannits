import type { Ref } from 'react'
import type { PracticeKey } from '../../db/types'
import { ru } from '../../content/ru'
import { SectionTitle } from '../../design/components'
import type { PracticeTileSummary } from '../../engine/recovery'
import {
  CopingHubTile,
  PracticeTile,
  SosTile,
} from './RecoveryTiles'
import { CognitiveDistortionsTile } from './CognitiveDistortionsTile'
import { CasinoDeconstructorTile } from './CasinoDeconstructorTile'
import { MotivationInterviewTile } from './MotivationInterviewTile'
import type { MotivationProgress } from '../../engine/motivationInterview'
import { LogicTrainerTile } from './LogicTrainerTile'

export interface RecoveryToolsSectionProps {
  practicesRef: Ref<HTMLElement>
  supportName?: string | null
  supportPhone?: string | null
  thoughtPractice?: PracticeTileSummary
  otherPractices: PracticeTileSummary[]
  copingCardCount: number
  onOpenSos: () => void
  onRecordUrge: () => void
  onOpenSettings: () => void
  onOpenPractice: (key: PracticeKey) => void
  onAddPractice: (key: PracticeKey) => void
  onOpenCopingHub: () => void
  onCreateCopingCard: () => void
  onOpenCognitiveDistortions: () => void
  cognitiveDistortionRounds: number
  onOpenCasinoDeconstructor: () => void
  casinoDeconstructorRounds: number
  motivationProgress: MotivationProgress
  onOpenMotivationInterview: () => void
  onOpenLogicTrainer: () => void
  logicTrainerRounds: number
}

/** Primary recovery actions and practices; the screen retains state ownership. */
export function RecoveryToolsSection({
  practicesRef,
  supportName,
  supportPhone,
  thoughtPractice,
  otherPractices,
  copingCardCount,
  onOpenSos,
  onRecordUrge,
  onOpenSettings,
  onOpenPractice,
  onAddPractice,
  onOpenCopingHub,
  onCreateCopingCard,
  onOpenCognitiveDistortions,
  cognitiveDistortionRounds,
  onOpenCasinoDeconstructor,
  casinoDeconstructorRounds,
  motivationProgress,
  onOpenMotivationInterview,
  onOpenLogicTrainer,
  logicTrainerRounds,
}: RecoveryToolsSectionProps) {
  return (
    <section
      ref={practicesRef}
      className="flex flex-col gap-1 scroll-mt-2"
      aria-labelledby="recovery-tools-heading"
    >
      <SectionTitle>
        <span id="recovery-tools-heading">{ru.plan.recovery.tile.toolsTitle}</span>
      </SectionTitle>
      <div className="grid grid-cols-2 gap-1">
        <SosTile
          size="mini"
          supportName={supportName}
          supportPhone={supportPhone}
          onOpenSos={onOpenSos}
          onRecordUrge={onRecordUrge}
          onOpenSettings={onOpenSettings}
        />
        {thoughtPractice && (
          <PracticeTile
            size="compact"
            summary={thoughtPractice}
            onOpen={() => onOpenPractice(thoughtPractice.key)}
            onAddTask={() => onAddPractice(thoughtPractice.key)}
          />
        )}
        <CasinoDeconstructorTile
          onOpen={onOpenCasinoDeconstructor}
          completedRounds={casinoDeconstructorRounds}
        />
        <MotivationInterviewTile
          progress={motivationProgress}
          onOpen={onOpenMotivationInterview}
        />
        <CognitiveDistortionsTile
          onOpen={onOpenCognitiveDistortions}
          completedRounds={cognitiveDistortionRounds}
        />
        <LogicTrainerTile
          onOpen={onOpenLogicTrainer}
          completedRounds={logicTrainerRounds}
        />
        <CopingHubTile
          wide
          size="mini"
          count={copingCardCount}
          onOpenHub={onOpenCopingHub}
          onCreateNew={onCreateCopingCard}
        />
        {otherPractices.map((summary) => (
          <PracticeTile
            key={summary.key}
            size="compact"
            summary={summary}
            onOpen={() => onOpenPractice(summary.key)}
            onAddTask={() => onAddPractice(summary.key)}
          />
        ))}
      </div>
    </section>
  )
}
