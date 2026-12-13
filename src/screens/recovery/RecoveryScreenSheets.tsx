import { Suspense, lazy, useEffect, useState } from 'react'
import type {
  CopingCard,
  MotivationFollowUp,
  MotivationInterviewSession,
  ThoughtRecord,
} from '../../db/types'
import { ru } from '../../content/ru'
import { ConfirmSheet } from '../../design/components'
import type { RecoveryView } from '../../state/planView'
import { CopingCardEditorSheet } from './CopingCardEditorSheet'
import { CopingCardViewSheet } from './CopingCardViewSheet'
import { CopingHubSheet } from './CopingHubSheet'
import { QuickUrgeSheet } from './QuickUrgeSheet'
import { RecoverySettingsSheet } from './RecoverySettingsSheet'
import { RecoveryDetailSheets } from './RecoveryDetailSheets'
import { SafetyPlanSheet } from './SafetyPlanSheet'
import { ThoughtHubSheet } from './ThoughtHubSheet'
import type { RecoveryHistoryTab } from './RecoveryTiles'
import type {
  MungerTendencyId,
  MungerQuizQuestion,
  MungerTrainingItem,
  GeneratedMungerExample,
} from './CognitiveDistortionsSheet'
import type { MotivationDraft } from './MotivationInterviewQuestion'

const LapseReviewSheet = lazy(() =>
  import('./LapseReviewSheet').then((m) => ({ default: m.LapseReviewSheet })),
)
const ThoughtRecordSheet = lazy(() =>
  import('./ThoughtRecordSheet').then((m) => ({ default: m.ThoughtRecordSheet })),
)
const MotivationInterviewSheet = lazy(() =>
  import('./MotivationInterviewSheet').then((m) => ({ default: m.MotivationInterviewSheet })),
)
const CognitiveDistortionsSheet = lazy(() =>
  import('./CognitiveDistortionsSheet').then((m) => ({ default: m.CognitiveDistortionsSheet })),
)
const CasinoDeconstructorSheet = lazy(() =>
  import('./CasinoDeconstructorSheet').then((m) => ({ default: m.CasinoDeconstructorSheet })),
)
const LogicTrainerSheet = lazy(() =>
  import('./LogicTrainerSheet').then((m) => ({ default: m.LogicTrainerSheet })),
)

/** Защёлка: монтирует тяжёлую шторку при первом открытии и сохраняет её для анимации закрытия. */
function useOpenedOnce(open: boolean): boolean {
  const [mounted, setMounted] = useState(open)
  useEffect(() => {
    if (open) setMounted(true)
  }, [open])
  return mounted || open
}

export interface CopingCardDraft {
  title: string
  trigger: string
  thought: string
  action: string
  color: string
  icon: string
}

export interface RecoveryScreenSheetState {
  view: RecoveryView
  milestonesOpen: boolean
  whyStepOpen: boolean
  supportPlanOpen: boolean
  historyTab: RecoveryHistoryTab | null
  safetyOpen: boolean
  urgeOpen: boolean
  lapseOpen: boolean
  thoughtHubOpen: boolean
  thoughtOpen: boolean
  returnToThoughtHub: boolean
  distortionsOpen: boolean
  casinoOpen: boolean
  motivationOpen: boolean
  logicOpen: boolean
  copingHubOpen: boolean
  returnToCopingHub: boolean
  viewingCard: CopingCard | null
  editingCard: CopingCard | null
  cardEditorOpen: boolean
  deletingCard: CopingCard | null
  settingsOpen: boolean
  settingsFocus: 'barriers' | null
  safetyPracticeKey: 'halt' | 'safety'
}

export interface RecoveryScreenSheetActions {
  closeMilestones: () => void
  closeWhyStep: () => void
  recommendationAction: () => void
  closeSupportPlan: () => void
  editPlan: () => void
  changeHistoryTab: (tab: RecoveryHistoryTab | null) => void
  prepareSafety: () => void
  closeSafety: () => void
  openUrge: () => void
  closeUrge: () => void
  closeLapse: () => void
  closeThoughtHub: () => void
  newThought: () => void
  deleteThought: (id: string) => void
  discussThought: (thought: ThoughtRecord) => void
  closeThought: () => void
  backFromThought: () => void
  closeDistortions: () => void
  completeDistortionPractice: () => Promise<void>
  generateDistortionExample: (id: MungerTendencyId) => Promise<GeneratedMungerExample | null>
  closeCasino: () => void
  completeCasinoPractice: () => Promise<void>
  closeMotivation: () => void
  saveMotivationSession: (draft: MotivationDraft) => Promise<MotivationInterviewSession>
  recordMotivationFollowUp: (id: string, outcome: MotivationFollowUp) => Promise<void>
  discussMotivationWithCoach: (prompt: string) => void
  startMotivationNextStep: (session: MotivationInterviewSession) => void
  closeLogic: () => void
  completeLogicPractice: () => Promise<void>
  closeCopingHub: () => void
  createCopingCard: () => void
  openCopingCard: (card: CopingCard) => void
  editCopingCard: (card: CopingCard) => void
  deleteCopingCard: (card: CopingCard) => void
  closeViewingCard: () => void
  backFromViewingCard: () => void
  editViewingCard: (card: CopingCard) => void
  addTaskFromCopingCard: (card: CopingCard) => void
  closeCardEditor: () => void
  backFromCardEditor: () => void
  saveCopingCard: (data: CopingCardDraft) => Promise<void>
  closeDeleteConfirmation: () => void
  confirmDeleteCard: () => void
  closeSettings: () => void
}

interface RecoveryScreenSheetsProps {
  state: RecoveryScreenSheetState
  actions: RecoveryScreenSheetActions
  distortionCatalog: readonly MungerTrainingItem[]
  distortionQuestions: readonly MungerQuizQuestion[]
  distortionAiAvailable: boolean
  coachAiAvailable: boolean
}

/** Modal views for «Опора». State and all data mutations remain in RecoveryScreen. */
export function RecoveryScreenSheets({
  state,
  actions,
  distortionCatalog,
  distortionQuestions,
  distortionAiAvailable,
  coachAiAvailable,
}: RecoveryScreenSheetsProps) {
  const { view } = state
  const mountLapse = useOpenedOnce(state.lapseOpen)
  const mountThought = useOpenedOnce(state.thoughtOpen)
  const mountMotivation = useOpenedOnce(state.motivationOpen)
  const mountDistortions = useOpenedOnce(state.distortionsOpen)
  const mountCasino = useOpenedOnce(state.casinoOpen)
  const mountLogic = useOpenedOnce(state.logicOpen)

  return (
    <>
      <RecoveryDetailSheets
        view={view}
        milestonesOpen={state.milestonesOpen}
        whyStepOpen={state.whyStepOpen}
        supportPlanOpen={state.supportPlanOpen}
        historyTab={state.historyTab}
        onCloseMilestones={actions.closeMilestones}
        onCloseWhyStep={actions.closeWhyStep}
        onRecommendationAction={actions.recommendationAction}
        onCloseSupportPlan={actions.closeSupportPlan}
        onEditPlan={actions.editPlan}
        onHistoryTabChange={actions.changeHistoryTab}
        onPrepareSafety={actions.prepareSafety}
      />

      <SafetyPlanSheet
        open={state.safetyOpen}
        onClose={actions.closeSafety}
        onUrge={actions.openUrge}
        practiceKey={state.safetyPracticeKey}
      />
      <QuickUrgeSheet open={state.urgeOpen} onClose={actions.closeUrge} />
      <ThoughtHubSheet
        open={state.thoughtHubOpen}
        onClose={actions.closeThoughtHub}
        thoughts={view.thoughtsSorted}
        thoughtDates={view.thoughtDates}
        onNewThought={actions.newThought}
        onDeleteThought={actions.deleteThought}
        onDiscussWithCoach={actions.discussThought}
      />
      <Suspense fallback={null}>
        {mountLapse && <LapseReviewSheet open={state.lapseOpen} onClose={actions.closeLapse} />}
        {mountThought && (
          <ThoughtRecordSheet
            open={state.thoughtOpen}
            onClose={actions.closeThought}
            onBack={state.returnToThoughtHub ? actions.backFromThought : undefined}
          />
        )}
        {mountMotivation && (
          <MotivationInterviewSheet
            open={state.motivationOpen}
            onClose={actions.closeMotivation}
            progress={view.motivationProgress}
            values={view.plan.values}
            canDiscussWithCoach={coachAiAvailable}
            onSave={actions.saveMotivationSession}
            onRecordFollowUp={actions.recordMotivationFollowUp}
            onDiscussWithCoach={actions.discussMotivationWithCoach}
            onStartNextStep={actions.startMotivationNextStep}
          />
        )}
        {mountDistortions && (
          <CognitiveDistortionsSheet
            open={state.distortionsOpen}
            onClose={actions.closeDistortions}
            catalog={distortionCatalog}
            questions={distortionQuestions}
            aiAvailable={distortionAiAvailable}
            onGenerateExample={actions.generateDistortionExample}
            onComplete={actions.completeDistortionPractice}
          />
        )}
        {mountCasino && (
          <CasinoDeconstructorSheet
            open={state.casinoOpen}
            onClose={actions.closeCasino}
            dailySpend={view.plan.dailySpend}
            currency={view.plan.currency}
            onComplete={actions.completeCasinoPractice}
          />
        )}
        {mountLogic && (
          <LogicTrainerSheet
            open={state.logicOpen}
            onClose={actions.closeLogic}
            onComplete={actions.completeLogicPractice}
          />
        )}
      </Suspense>
      <CopingHubSheet
        open={state.copingHubOpen}
        onClose={actions.closeCopingHub}
        cards={view.copingCards}
        onCreateNew={actions.createCopingCard}
        onOpenCard={actions.openCopingCard}
        onEditCard={actions.editCopingCard}
        onDeleteCard={actions.deleteCopingCard}
      />
      <CopingCardViewSheet
        open={state.viewingCard !== null}
        card={state.viewingCard}
        onClose={actions.closeViewingCard}
        onBack={actions.backFromViewingCard}
        onEdit={actions.editViewingCard}
        onAddTask={actions.addTaskFromCopingCard}
      />
      <CopingCardEditorSheet
        open={state.cardEditorOpen}
        card={state.editingCard}
        onClose={actions.closeCardEditor}
        onBack={state.returnToCopingHub ? actions.backFromCardEditor : undefined}
        onSave={actions.saveCopingCard}
      />
      <ConfirmSheet
        open={state.deletingCard !== null}
        title={ru.plan.recovery.coping.deleteConfirmTitle(state.deletingCard?.title ?? '')}
        message={ru.plan.recovery.coping.deleteConfirmHint}
        confirmLabel={ru.plan.recovery.coping.deleteAction}
        danger
        onClose={actions.closeDeleteConfirmation}
        onConfirm={actions.confirmDeleteCard}
      />
      <RecoverySettingsSheet
        open={state.settingsOpen}
        onClose={actions.closeSettings}
        focus={state.settingsFocus}
      />
    </>
  )
}
