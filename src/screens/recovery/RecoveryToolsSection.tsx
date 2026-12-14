import { useState, type Ref } from 'react'
import type { PracticeKey } from '../../db/types'
import { ru } from '../../content/ru'
import { Disclosure, SectionTitle } from '../../design/components'
import type { PracticeTileSummary } from '../../engine/recovery'
import {
  CopingHubTile,
  PracticeTile,
  TileGrid,
} from './RecoveryTiles'
import { CognitiveDistortionsTile } from './CognitiveDistortionsTile'
import { CasinoDeconstructorTile } from './CasinoDeconstructorTile'
import { MotivationInterviewTile } from './MotivationInterviewTile'
import type { MotivationProgress } from '../../engine/motivationInterview'
import { LogicTrainerTile } from './LogicTrainerTile'

/** Тренажёры, которые есть всегда: искажения, логика, казино, мотивация. */
const TRAINER_COUNT = 4

export interface RecoveryToolsSectionProps {
  practicesRef: Ref<HTMLElement>
  thoughtPractice?: PracticeTileSummary
  otherPractices: PracticeTileSummary[]
  copingCardCount: number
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

/** Primary recovery practices; the screen retains state ownership. */
export function RecoveryToolsSection({
  practicesRef,
  thoughtPractice,
  otherPractices,
  copingCardCount,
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
  const [trainersOpen, setTrainersOpen] = useState(false)
  // scroll-mt: шаг «Перейти к практикам» прокручивает сюда, и заголовок не должен уйти под шапку
  return (
    <section
      ref={practicesRef}
      className="flex flex-col gap-1 scroll-mt-[calc(env(safe-area-inset-top)+var(--stride-touch)+var(--stride-space-1))]"
      aria-labelledby="recovery-tools-heading"
    >
      <SectionTitle>
        <span id="recovery-tools-heading">{ru.plan.recovery.tile.toolsTitle}</span>
      </SectionTitle>
      <TileGrid>
        {thoughtPractice && (
          <PracticeTile
            summary={thoughtPractice}
            onOpen={() => onOpenPractice(thoughtPractice.key)}
            onAddTask={() => onAddPractice(thoughtPractice.key)}
          />
        )}
        <CopingHubTile count={copingCardCount} onOpenHub={onOpenCopingHub} onCreateNew={onCreateCopingCard} />
      </TileGrid>
      <Disclosure
        open={trainersOpen}
        onToggle={() => setTrainersOpen((open) => !open)}
        controls="recovery-trainers"
        label={
          trainersOpen
            ? ru.plan.recovery.tile.toolsHide
            : ru.plan.recovery.tile.toolsShow(TRAINER_COUNT + otherPractices.length)
        }
      />
      <div id="recovery-trainers" className={trainersOpen ? '' : 'hidden'}>
        {trainersOpen && (
          <TileGrid>
            <CognitiveDistortionsTile onOpen={onOpenCognitiveDistortions} completedRounds={cognitiveDistortionRounds} />
            <LogicTrainerTile onOpen={onOpenLogicTrainer} completedRounds={logicTrainerRounds} />
            <CasinoDeconstructorTile onOpen={onOpenCasinoDeconstructor} completedRounds={casinoDeconstructorRounds} />
            <MotivationInterviewTile progress={motivationProgress} onOpen={onOpenMotivationInterview} />
            {otherPractices.map((summary) => (
              <PracticeTile
                key={summary.key}
                summary={summary}
                onOpen={() => onOpenPractice(summary.key)}
                onAddTask={() => onAddPractice(summary.key)}
              />
            ))}
          </TileGrid>
        )}
      </div>
    </section>
  )
}
