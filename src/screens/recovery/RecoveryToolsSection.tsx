import { useState, type Ref } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { PracticeKey } from '../../db/types'
import { ru } from '../../content/ru'
import { Icon, SectionTitle } from '../../design/components'
import { haptic } from '../../design/haptics'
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

/** Тренажёры, которые есть всегда: искажения, логика, казино, мотивация. */
const TRAINER_COUNT = 4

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
  const [trainersOpen, setTrainersOpen] = useState(false)
  return (
    <section
      ref={practicesRef}
      className="flex flex-col gap-2 scroll-mt-2"
      aria-labelledby="recovery-tools-heading"
    >
      <SosTile
        supportName={supportName}
        supportPhone={supportPhone}
        onOpenSos={onOpenSos}
        onRecordUrge={onRecordUrge}
        onOpenSettings={onOpenSettings}
      />
      <div className="flex flex-col gap-1.5">
        <SectionTitle>
          <span id="recovery-tools-heading">{ru.plan.recovery.tile.toolsTitle}</span>
        </SectionTitle>
        {thoughtPractice && (
          <PracticeTile
            size="compact"
            summary={thoughtPractice}
            onOpen={() => onOpenPractice(thoughtPractice.key)}
            onAddTask={() => onAddPractice(thoughtPractice.key)}
          />
        )}
        <CopingHubTile
          wide
          size="mini"
          count={copingCardCount}
          onOpenHub={onOpenCopingHub}
          onCreateNew={onCreateCopingCard}
        />
        <button
          type="button"
          aria-expanded={trainersOpen}
          aria-controls="recovery-trainers"
          onClick={() => {
            haptic()
            setTrainersOpen((open) => !open)
          }}
          className="touch flex w-full items-center justify-between gap-1 rounded-card bg-fill px-2 py-1.5 text-left text-body font-semibold"
        >
          <span>
            {trainersOpen
              ? ru.plan.recovery.tile.toolsHide
              : ru.plan.recovery.tile.toolsShow(TRAINER_COUNT + otherPractices.length)}
          </span>
          <Icon icon={trainersOpen ? ChevronUp : ChevronDown} size={18} className="shrink-0 text-label-secondary" />
        </button>
        <div id="recovery-trainers" className={trainersOpen ? 'flex flex-col gap-1.5' : 'hidden'}>
          {trainersOpen && (
            <>
              <CognitiveDistortionsTile onOpen={onOpenCognitiveDistortions} completedRounds={cognitiveDistortionRounds} />
              <LogicTrainerTile onOpen={onOpenLogicTrainer} completedRounds={logicTrainerRounds} />
              <CasinoDeconstructorTile onOpen={onOpenCasinoDeconstructor} completedRounds={casinoDeconstructorRounds} />
              <MotivationInterviewTile progress={motivationProgress} onOpen={onOpenMotivationInterview} />
              {otherPractices.map((summary) => (
                <PracticeTile
                  key={summary.key}
                  size="compact"
                  summary={summary}
                  onOpen={() => onOpenPractice(summary.key)}
                  onAddTask={() => onAddPractice(summary.key)}
                />
              ))}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
