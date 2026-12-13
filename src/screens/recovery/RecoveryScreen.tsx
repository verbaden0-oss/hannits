import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Settings } from 'lucide-react'
import type {
  CopingCard,
  MotivationInterviewSession,
  PracticeKey,
  ThoughtRecord,
} from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Icon, Screen } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { openChatSheet } from '../../design/navigation'
import { MUNGER_TENDENCIES, type MungerTendencyId } from '../../engine/coach/munger-tendencies'
import {
  filterMungerQuizQuestions,
  mungerQuizRound,
  type MungerQuizQuestion,
} from '../../engine/mungerTraining'
import { today } from '../../engine/dates'
import { useCoachAiStore } from '../../state/coachAi'
import { useRecoveryView } from '../../state/planView'
import { useRecoveryStore } from '../../state/recovery'
import { useSyncStore } from '../../state/sync'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { AddButton } from '../shell/AddButton'
import { ChatButton } from '../shell/ChatButton'
import { ProfileButton } from '../shell/ProfileButton'
import { MoodTracker } from './MoodTracker'
import { RecoveryToolsSection } from './RecoveryToolsSection'
import { RecoveryPlanSection } from './RecoveryPlanSection'
import { RecoveryHistorySection } from './RecoveryHistorySection'
import { RecoveryScreenSheets, type RecoveryScreenSheetActions } from './RecoveryScreenSheets'
import { RecoverySetupView } from './RecoverySetupView'
import type { RecoveryHistoryTab } from './RecoveryTiles'
import type { MungerTrainingItem } from './CognitiveDistortionsSheet'
import type { MotivationDraft } from './MotivationInterviewQuestion'

let cachedMungerCatalog: MungerTrainingItem[] | null = null
function getMungerCatalog(): MungerTrainingItem[] {
  if (!cachedMungerCatalog) {
    cachedMungerCatalog = MUNGER_TENDENCIES.map((id) => ({
      id,
      name: ru.munger.tendencies[id].name,
      hint: ru.munger.tendencies[id].hint,
      example: ru.munger.tendencies[id].example,
    }))
  }
  return cachedMungerCatalog
}

let cachedMungerQuiz: MungerQuizQuestion[] | null = null
function getMungerQuiz(): MungerQuizQuestion[] {
  if (!cachedMungerQuiz) {
    cachedMungerQuiz = filterMungerQuizQuestions(
      MUNGER_TENDENCIES.map((id) => {
        const item = ru.munger.tendencies[id]
        return {
          id,
          prompt: item.example,
          correctId: id,
          options: [...item.options],
          explanation: item.hint,
        }
      }),
    )
  }
  return cachedMungerQuiz
}

/**
 * «Восстановление» (вкладка «Опора» в таб-баре):
 * единая плиточная архитектура в стиле привычек и задач, быстрый SOS сверху,
 * 2×3 сетка практик и плана опоры, история в компактных шторках.
 */
export function RecoveryScreen() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const m = useMotion()
  const view = useRecoveryView()
  const setEnabled = useRecoveryStore((s) => s.setEnabled)
  const completePractice = useRecoveryStore((s) => s.completePractice)
  const saveMotivationSession = useRecoveryStore((s) => s.saveMotivationSession)
  const recordMotivationFollowUp = useRecoveryStore((s) => s.recordMotivationFollowUp)
  const removeThought = useRecoveryStore((s) => s.removeThought)
  const addCopingCard = useRecoveryStore((s) => s.addCopingCard)
  const updateCopingCard = useRecoveryStore((s) => s.updateCopingCard)
  const removeCopingCard = useRecoveryStore((s) => s.removeCopingCard)
  const addTask = useTaskStore((s) => s.add)
  const toast = useUiStore((s) => s.toast)
  const coachEnabled = useCoachAiStore((s) => s.settings?.enabled === true)
  const requestDistortionExercise = useCoachAiStore((s) => s.generateDistortionExercise)
  const sessionToken = useSyncStore((s) => s.session?.token ?? null)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [safetyOpen, setSafetyOpen] = useState(false)
  const [urgeOpen, setUrgeOpen] = useState(false)
  const [lapseOpen, setLapseOpen] = useState(false)
  const [thoughtHubOpen, setThoughtHubOpen] = useState(false)
  const [thoughtOpen, setThoughtOpen] = useState(false)
  const [returnToThoughtHub, setReturnToThoughtHub] = useState(false)
  const [distortionsOpen, setDistortionsOpen] = useState(false)
  const [casinoOpen, setCasinoOpen] = useState(false)
  const [motivationOpen, setMotivationOpen] = useState(false)
  const [logicOpen, setLogicOpen] = useState(false)
  const [distortionQuizOffset, setDistortionQuizOffset] = useState(0)
  const [copingHubOpen, setCopingHubOpen] = useState(false)
  const [returnToCopingHub, setReturnToCopingHub] = useState(false)
  const [viewingCard, setViewingCard] = useState<CopingCard | null>(null)
  const [editingCard, setEditingCard] = useState<CopingCard | null>(null)
  const [cardEditorOpen, setCardEditorOpen] = useState(false)
  const [deletingCard, setDeletingCard] = useState<CopingCard | null>(null)
  const [rhythmFlipped, setRhythmFlipped] = useState(false)
  const [pillarsFlipped, setPillarsFlipped] = useState(false)
  const [milestonesOpen, setMilestonesOpen] = useState(false)
  const [supportPlanOpen, setSupportPlanOpen] = useState(false)
  const [whyStepOpen, setWhyStepOpen] = useState(false)
  const [historyTab, setHistoryTab] = useState<RecoveryHistoryTab | null>(null)
  const [safetyPracticeKey, setSafetyPracticeKey] = useState<'halt' | 'safety'>('safety')
  const [settingsFocus, setSettingsFocus] = useState<'barriers' | null>(null)
  const practicesRef = useRef<HTMLElement>(null)

  const plan = view.plan

  // Прямые ссылки ?open=thought|lapse|urge|urges|reviews|plan|safety|coping|casino|distortions|logic (плашки и источники Чата).
  useEffect(() => {
    const target = searchParams.get('open')
    if (!target) return
    const cardId = searchParams.get('card')
    if (target === 'thought') setThoughtHubOpen(true)
    else if (target === 'thought-new') setThoughtOpen(true)
    else if (target === 'lapse') setLapseOpen(true)
    else if (target === 'urge') setUrgeOpen(true)
    else if (target === 'urges' || target === 'reviews') setHistoryTab(target)
    else if (target === 'plan') setSupportPlanOpen(true)
    else if (target === 'casino') setCasinoOpen(true)
    else if (target === 'motivation') setMotivationOpen(true)
    else if (target === 'distortions') setDistortionsOpen(true)
    else if (target === 'logic') setLogicOpen(true)
    else if (target === 'halt') {
      setSafetyPracticeKey('halt')
      setSafetyOpen(true)
    } else if (target === 'safety') {
      setSafetyPracticeKey('safety')
      setSafetyOpen(true)
    } else if (target === 'coping') {
      const targetCard = cardId ? view.copingCards.find((c) => c.id === cardId) ?? null : null
      if (targetCard) setViewingCard(targetCard)
      else setCopingHubOpen(true)
    }
    const next = new URLSearchParams(searchParams)
    next.delete('open')
    next.delete('card')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, view.copingCards])

  const discussThought = (thought: ThoughtRecord) => {
    setThoughtHubOpen(false)
    setHistoryTab(null)
    const dateLabel = formatDate(thought.date, Number(thought.date.slice(0, 4)))
    const core = (thought.automaticThought || thought.situation || '').trim().slice(0, 200)
    openChatSheet({
      mode: 'cbt_dialogue',
      prompt: ru.plan.recovery.thoughtHub.promptFromThought(dateLabel, core),
      thoughtContext: {
        id: thought.id,
        date: thought.date,
        situation: thought.situation,
        automaticThought: thought.automaticThought,
        emotions: thought.emotions,
        evidenceFor: thought.evidenceFor,
        evidenceAgainst: thought.evidenceAgainst,
        balancedThought: thought.balancedThought,
        distortions: thought.distortions,
      },
    })
  }

  const openPractice = (key: PracticeKey) => {
    if (key === 'halt' || key === 'safety') {
      setSafetyPracticeKey(key)
      setSafetyOpen(true)
    } else if (key === 'urge') setUrgeOpen(true)
    else if (key === 'lapse') setLapseOpen(true)
    else if (key === 'cognitiveDistortions') setDistortionsOpen(true)
    else if (key === 'casinoDeconstructor') setCasinoOpen(true)
    else if (key === 'logicTrainer') setLogicOpen(true)
    else setThoughtHubOpen(true)
  }

  const recommendationAction = () => {
    const { key, nextStep } = view.recommendation
    if (key === 'safety-plan') {
      setSafetyPracticeKey('safety')
      setSafetyOpen(true)
    } else if (key === 'add-barrier') {
      setSettingsFocus('barriers')
      setSettingsOpen(true)
    } else if (key === 'previous-step' && nextStep) {
      void addTask({ title: nextStep, date: today() })
        .then(() => toast(ru.plan.recovery.recommendation.taskAdded))
        .catch(() => toast(ru.common.saveError))
    } else if (key === 'start-small') {
      setUrgeOpen(true)
    } else {
      practicesRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }
  }

  const addPractice = (key: PracticeKey) => {
    const title = ru.plan.recovery.practice[key].title
    void addTask({ title, date: today(), practiceKey: key })
      .then(() => toast(ru.plan.recovery.practiceAdded))
      .catch(() => toast(ru.common.saveError))
  }
  const completeDistortionPractice = async () => {
    await completePractice('cognitiveDistortions')
    const quiz = getMungerQuiz()
    if (quiz.length > 0) {
      setDistortionQuizOffset((offset) => (offset + 5) % quiz.length)
    }
    toast(ru.plan.recovery.practiceCompletedToast)
  }
  const completeCasinoPractice = async () => {
    await completePractice('casinoDeconstructor')
    toast(ru.casino.footer.savedToast)
  }
  const discussMotivationWithCoach = (prompt: string) => {
    window.setTimeout(() => openChatSheet({ prompt }), 240)
  }
  const startMotivationNextStep = (session: MotivationInterviewSession) => {
    if (session.nextStep === 'none') return
    if (session.nextStep === 'task') {
      const title = session.nextStepText.trim()
      if (!title) return
      void addTask({ title, date: today() })
        .then(() => toast(ru.plan.recovery.recommendation.taskAdded))
        .catch(() => toast(ru.common.saveError))
      return
    }
    window.setTimeout(() => {
      if (session.nextStep === 'casinoDeconstructor') setCasinoOpen(true)
      else if (session.nextStep === 'cognitiveDistortions') setDistortionsOpen(true)
      else if (session.nextStep === 'thought') setThoughtHubOpen(true)
      else if (session.nextStep === 'halt') {
        setSafetyPracticeKey('halt')
        setSafetyOpen(true)
      }
    }, 240)
  }
  const completeLogicPractice = async () => {
    await completePractice('logicTrainer')
    toast(ru.logic.footer.savedToast)
  }
  const generateDistortionExample = async (id: MungerTendencyId) => {
    if (!coachEnabled || !sessionToken) return null
    return requestDistortionExercise(id, sessionToken)
  }
  const openSettings = (focus: 'barriers' | null = null) => {
    setSettingsFocus(focus)
    setSettingsOpen(true)
  }

  const thoughtPractice = view.practices[0]
  const otherPractices = view.practices.slice(1)

  return (
    <>
      {!plan.enabled ? (
        <RecoverySetupView
          plan={plan}
          onOpenSos={() => navigate('/sos')}
          onEnable={() => {
            void setEnabled(true)
              .then(() => toast(ru.plan.recovery.enabledToast))
              .catch(() => toast(ru.common.saveError))
          }}
          onOpenUrge={() => setUrgeOpen(true)}
        />
      ) : (
        <Screen
          title={ru.plan.recovery.title}
          subtitle={ru.plan.recovery.subtitle}
          leading={<ProfileButton />}
          tabbed
          trailing={
            <div className="flex items-center">
              <ChatButton />
              <AddButton />
              <motion.button
                type="button"
                whileTap={m.pressIcon.whileTap}
                transition={m.spring}
                onClick={() => {
                  haptic()
                  openSettings()
                }}
                aria-label={ru.plan.recovery.settingsTitle}
                className="touch flex items-center justify-center text-accent"
              >
                <Icon icon={Settings} size={22} />
              </motion.button>
            </div>
          }
        >
          <RecoveryToolsSection
            practicesRef={practicesRef}
            supportName={plan.supportContact?.name}
            supportPhone={plan.supportContact?.phone}
            thoughtPractice={thoughtPractice}
            otherPractices={otherPractices}
            copingCardCount={view.copingCards.length}
            onOpenSos={() => navigate('/sos')}
            onRecordUrge={() => setUrgeOpen(true)}
            onOpenSettings={() => openSettings()}
            onOpenPractice={openPractice}
            onAddPractice={addPractice}
            onOpenCopingHub={() => setCopingHubOpen(true)}
            onCreateCopingCard={() => {
              setReturnToCopingHub(true)
              setEditingCard(null)
              setCardEditorOpen(true)
            }}
            onOpenCognitiveDistortions={() => setDistortionsOpen(true)}
            cognitiveDistortionRounds={view.cognitiveDistortionRounds}
            onOpenCasinoDeconstructor={() => setCasinoOpen(true)}
            casinoDeconstructorRounds={view.casinoDeconstructorRounds}
            motivationProgress={view.motivationProgress}
            onOpenMotivationInterview={() => setMotivationOpen(true)}
            onOpenLogicTrainer={() => setLogicOpen(true)}
            logicTrainerRounds={view.logicTrainerRounds}
          />

          <MoodTracker />

          <RecoveryPlanSection
            view={view}
            rhythmFlipped={rhythmFlipped}
            pillarsFlipped={pillarsFlipped}
            onToggleRhythm={() => setRhythmFlipped((value) => !value)}
            onOpenMilestones={() => setMilestonesOpen(true)}
            onOpenSettings={() => openSettings()}
            onRecommendationAction={recommendationAction}
            onExplainRecommendation={() => setWhyStepOpen(true)}
            onAddRecommendationTask={
              view.recommendation.nextStep
                ? () => {
                    const step = view.recommendation.nextStep
                    if (!step) return
                    void addTask({ title: step, date: today() })
                      .then(() => toast(ru.plan.recovery.recommendation.taskAdded))
                      .catch(() => toast(ru.common.saveError))
                  }
                : undefined
            }
            onTogglePillars={() => setPillarsFlipped((value) => !value)}
            onOpenSupportPlan={() => setSupportPlanOpen(true)}
          />

          <RecoveryHistorySection
            view={view}
            onOpenTab={(tab) => {
              if (tab === 'thoughts') setThoughtHubOpen(true)
              else setHistoryTab(tab)
            }}
          />
        </Screen>
      )}

      <RecoveryScreenSheets
        state={{
          view,
          milestonesOpen,
          whyStepOpen,
          supportPlanOpen,
          historyTab,
          safetyOpen,
          urgeOpen,
          lapseOpen,
          thoughtHubOpen,
          thoughtOpen,
          returnToThoughtHub,
          distortionsOpen,
          casinoOpen,
          motivationOpen,
          logicOpen,
          copingHubOpen,
          returnToCopingHub,
          viewingCard,
          editingCard,
          cardEditorOpen,
          deletingCard,
          settingsOpen,
          settingsFocus,
          safetyPracticeKey,
        }}
        actions={{
          closeMilestones: () => setMilestonesOpen(false),
          closeWhyStep: () => setWhyStepOpen(false),
          recommendationAction,
          closeSupportPlan: () => setSupportPlanOpen(false),
          editPlan: () => {
            setSupportPlanOpen(false)
            openSettings()
          },
          changeHistoryTab: setHistoryTab,
          prepareSafety: () => {
            setSafetyPracticeKey('safety')
            setSafetyOpen(true)
          },
          closeSafety: () => setSafetyOpen(false),
          openUrge: () => setUrgeOpen(true),
          closeUrge: () => setUrgeOpen(false),
          closeLapse: () => setLapseOpen(false),
          closeThoughtHub: () => setThoughtHubOpen(false),
          newThought: () => {
            setThoughtHubOpen(false)
            setReturnToThoughtHub(true)
            setThoughtOpen(true)
          },
          deleteThought: (id) => {
            void removeThought(id)
              .then(() => toast(ru.plan.recovery.thoughtHub.deletedToast))
              .catch(() => toast(ru.common.saveError))
          },
          discussThought,
          closeThought: () => {
            setThoughtOpen(false)
            setReturnToThoughtHub(false)
          },
          backFromThought: () => {
            setThoughtOpen(false)
            setReturnToThoughtHub(false)
            setThoughtHubOpen(true)
          },
          closeDistortions: () => setDistortionsOpen(false),
          completeDistortionPractice,
          generateDistortionExample,
          closeCasino: () => setCasinoOpen(false),
          completeCasinoPractice,
          closeMotivation: () => setMotivationOpen(false),
          saveMotivationSession: (draft: MotivationDraft) => saveMotivationSession(draft),
          recordMotivationFollowUp,
          discussMotivationWithCoach,
          startMotivationNextStep,
          closeLogic: () => setLogicOpen(false),
          completeLogicPractice,
          closeCopingHub: () => setCopingHubOpen(false),
          createCopingCard: () => {
            setCopingHubOpen(false)
            setReturnToCopingHub(true)
            setEditingCard(null)
            setCardEditorOpen(true)
          },
          openCopingCard: (card) => {
            setCopingHubOpen(false)
            setViewingCard(card)
          },
          editCopingCard: (card) => {
            setCopingHubOpen(false)
            setReturnToCopingHub(true)
            setEditingCard(card)
            setCardEditorOpen(true)
          },
          deleteCopingCard: setDeletingCard,
          closeViewingCard: () => setViewingCard(null),
          backFromViewingCard: () => {
            setViewingCard(null)
            setCopingHubOpen(true)
          },
          editViewingCard: (card) => {
            setViewingCard(null)
            setReturnToCopingHub(true)
            setEditingCard(card)
            setCardEditorOpen(true)
          },
          addTaskFromCopingCard: (card) => {
            void addTask({ title: card.action, date: today(), practiceKey: 'thought' })
              .then(() => toast(ru.plan.recovery.coping.taskAddedToast))
              .catch(() => toast(ru.common.saveError))
          },
          closeCardEditor: () => {
            setCardEditorOpen(false)
            setReturnToCopingHub(false)
          },
          backFromCardEditor: () => {
            setCardEditorOpen(false)
            setReturnToCopingHub(false)
            setCopingHubOpen(true)
          },
          saveCopingCard: async (data) => {
            if (editingCard) {
              await updateCopingCard(editingCard.id, data)
            } else {
              await addCopingCard({ ...data, source: 'user' })
            }
            toast(ru.plan.recovery.coping.savedToast)
            if (returnToCopingHub) {
              setReturnToCopingHub(false)
              setCopingHubOpen(true)
            }
          },
          closeDeleteConfirmation: () => setDeletingCard(null),
          confirmDeleteCard: () => {
            if (deletingCard) {
              void removeCopingCard(deletingCard.id)
                .then(() => toast(ru.plan.recovery.coping.deletedToast))
                .catch(() => toast(ru.common.saveError))
            }
            setDeletingCard(null)
          },
          closeSettings: () => setSettingsOpen(false),
        } satisfies RecoveryScreenSheetActions}
        distortionCatalog={getMungerCatalog()}
        distortionQuestions={mungerQuizRound(getMungerQuiz(), distortionQuizOffset, 5).map((question) => ({
          ...question,
          options: [...question.options],
        }))}
        distortionAiAvailable={coachEnabled && Boolean(sessionToken)}
        coachAiAvailable={coachEnabled && Boolean(sessionToken)}
      />
    </>
  )
}
