import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Settings } from 'lucide-react'
import type { CopingCard, PracticeKey, ThoughtRecord } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { ConfirmSheet, Icon, Screen, SectionTitle } from '../../design/components'
import { openChatSheet } from '../../design/navigation'
import { today } from '../../engine/dates'
import { useRecoveryView } from '../../state/planView'
import { useRecoveryStore } from '../../state/recovery'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { ChatButton } from '../shell/ChatButton'
import { ProfileButton } from '../shell/ProfileButton'
import { CopingCardEditorSheet } from './CopingCardEditorSheet'
import { CopingCardViewSheet } from './CopingCardViewSheet'
import { CopingHubSheet } from './CopingHubSheet'
import { LapseReviewSheet } from './LapseReviewSheet'
import { MoodTracker } from './MoodTracker'
import { QuickUrgeSheet } from './QuickUrgeSheet'
import { RecoverySettingsSheet } from './RecoverySettingsSheet'
import {
  CopingHubTile,
  EnableRecoveryTile,
  HistoryTileGrid,
  NextStepTile,
  PracticeTile,
  RhythmTile,
  SosTile,
  SupportPlanTile,
  type RecoveryHistoryTab,
} from './RecoveryTiles'
import { SafetyPlanSheet } from './SafetyPlanSheet'
import { RecoveryDetailSheets } from './RecoveryDetailSheets'
import { ThoughtHubSheet } from './ThoughtHubSheet'
import { ThoughtRecordSheet } from './ThoughtRecordSheet'

/**
 * «Восстановление» (вкладка «Опора» в таб-баре):
 * единая плиточная архитектура в стиле привычек и задач, быстрый SOS сверху,
 * 2×3 сетка практик и плана опоры, история в компактных шторках.
 */
export function RecoveryScreen() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const view = useRecoveryView()
  const setEnabled = useRecoveryStore((s) => s.setEnabled)
  const removeThought = useRecoveryStore((s) => s.removeThought)
  const addCopingCard = useRecoveryStore((s) => s.addCopingCard)
  const updateCopingCard = useRecoveryStore((s) => s.updateCopingCard)
  const removeCopingCard = useRecoveryStore((s) => s.removeCopingCard)
  const addTask = useTaskStore((s) => s.add)
  const toast = useUiStore((s) => s.toast)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [safetyOpen, setSafetyOpen] = useState(false)
  const [urgeOpen, setUrgeOpen] = useState(false)
  const [lapseOpen, setLapseOpen] = useState(false)
  const [thoughtHubOpen, setThoughtHubOpen] = useState(false)
  const [thoughtOpen, setThoughtOpen] = useState(false)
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

  // Поддержка прямых ссылок ?open=thought|lapse|urge|safety|coping (из плашек и глазика Чата).
  useEffect(() => {
    const target = searchParams.get('open')
    if (!target) return
    const cardId = searchParams.get('card')
    if (target === 'thought') setThoughtHubOpen(true)
    else if (target === 'thought-new') setThoughtOpen(true)
    else if (target === 'lapse') setLapseOpen(true)
    else if (target === 'urge') setUrgeOpen(true)
    else if (target === 'safety') {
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

  if (!plan.enabled) {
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
            onOpenSos={() => navigate('/sos')}
            onRecordUrge={() => setUrgeOpen(true)}
          />
          <EnableRecoveryTile
            onEnable={() => {
              void setEnabled(true)
                .then(() => toast(ru.plan.recovery.enabledToast))
                .catch(() => toast(ru.common.saveError))
            }}
          />
        </div>
        <MoodTracker />
        <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.intro}</p>
        <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>

        <SafetyPlanSheet open={safetyOpen} onClose={() => setSafetyOpen(false)} onUrge={() => setUrgeOpen(true)} practiceKey={safetyPracticeKey} />
        <QuickUrgeSheet open={urgeOpen} onClose={() => setUrgeOpen(false)} />
        <LapseReviewSheet open={lapseOpen} onClose={() => setLapseOpen(false)} />
        <ThoughtRecordSheet open={thoughtOpen} onClose={() => setThoughtOpen(false)} />
      </Screen>
    )
  }

  const thoughtPractice = view.practices[0]
  const otherPractices = view.practices.slice(1)

  return (
    <Screen
      title={ru.plan.recovery.title}
      subtitle={ru.plan.recovery.subtitle}
      leading={<ProfileButton />}
      tabbed
      trailing={
        <div className="flex items-center">
          <ChatButton />
          <button
            type="button"
            onClick={() => {
              setSettingsFocus(null)
              setSettingsOpen(true)
            }}
            aria-label={ru.plan.recovery.settingsTitle}
            className="touch flex items-center justify-center text-accent"
          >
            <Icon icon={Settings} size={22} />
          </button>
        </div>
      }
    >
      <section ref={practicesRef} className="flex flex-col gap-1 scroll-mt-2" aria-labelledby="recovery-tools-heading">
        <SectionTitle>
          <span id="recovery-tools-heading">{ru.plan.recovery.tile.toolsTitle}</span>
        </SectionTitle>
        <div className="grid grid-cols-2 gap-1">
          <SosTile
            size="mini"
            supportName={plan.supportContact?.name}
            supportPhone={plan.supportContact?.phone}
            onOpenSos={() => navigate('/sos')}
            onRecordUrge={() => setUrgeOpen(true)}
            onOpenSettings={() => {
              setSettingsFocus(null)
              setSettingsOpen(true)
            }}
          />
          {thoughtPractice && (
            <PracticeTile
              size="compact"
              summary={thoughtPractice}
              onOpen={() => openPractice(thoughtPractice.key)}
              onAddTask={() => addPractice(thoughtPractice.key)}
            />
          )}
          <CopingHubTile
            count={view.copingCards.length}
            onOpenHub={() => setCopingHubOpen(true)}
            onCreateNew={() => {
              setReturnToCopingHub(true)
              setEditingCard(null)
              setCardEditorOpen(true)
            }}
          />
          {otherPractices.map((summary) => (
            <PracticeTile
              key={summary.key}
              size="compact"
              summary={summary}
              onOpen={() => openPractice(summary.key)}
              onAddTask={() => addPractice(summary.key)}
            />
          ))}
        </div>
      </section>

      <MoodTracker />

      <section className="flex flex-col gap-1" aria-labelledby="recovery-rhythm-heading">
        <SectionTitle>
          <span id="recovery-rhythm-heading">{ru.plan.recovery.tile.rhythmPlanTitle}</span>
        </SectionTitle>
        <div className="grid grid-cols-2 gap-1">
          <RhythmTile
            size="compact"
            view={view}
            flipped={rhythmFlipped}
            onToggleFlip={() => setRhythmFlipped((v) => !v)}
            onOpenMilestones={() => setMilestonesOpen(true)}
            onOpenSettings={() => {
              setSettingsFocus(null)
              setSettingsOpen(true)
            }}
          />
          <NextStepTile
            size="compact"
            view={view}
            onAction={recommendationAction}
            onExplain={() => setWhyStepOpen(true)}
            onAddStepTask={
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
          />
          <SupportPlanTile
            wide
            size="compact"
            view={view}
            flipped={pillarsFlipped}
            onToggleFlip={() => setPillarsFlipped((v) => !v)}
            onOpenFull={() => setSupportPlanOpen(true)}
            onOpenSettings={() => {
              setSettingsFocus(null)
              setSettingsOpen(true)
            }}
          />
        </div>
      </section>

      <section className="flex flex-col gap-1" aria-labelledby="recovery-history-heading">
        <SectionTitle>
          <span id="recovery-history-heading">{ru.plan.recovery.historyTitle}</span>
        </SectionTitle>
        <HistoryTileGrid
          view={view}
          onOpenTab={(tab) => {
            if (tab === 'thoughts') setThoughtHubOpen(true)
            else setHistoryTab(tab)
          }}
        />
      </section>

      <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>

      <RecoveryDetailSheets
        view={view}
        milestonesOpen={milestonesOpen}
        whyStepOpen={whyStepOpen}
        supportPlanOpen={supportPlanOpen}
        historyTab={historyTab}
        onCloseMilestones={() => setMilestonesOpen(false)}
        onCloseWhyStep={() => setWhyStepOpen(false)}
        onRecommendationAction={recommendationAction}
        onCloseSupportPlan={() => setSupportPlanOpen(false)}
        onEditPlan={() => {
          setSupportPlanOpen(false)
          setSettingsFocus(null)
          setSettingsOpen(true)
        }}
        onHistoryTabChange={setHistoryTab}
        onPrepareSafety={() => {
          setSafetyPracticeKey('safety')
          setSafetyOpen(true)
        }}
      />

      <SafetyPlanSheet open={safetyOpen} onClose={() => setSafetyOpen(false)} onUrge={() => setUrgeOpen(true)} practiceKey={safetyPracticeKey} />
      <QuickUrgeSheet open={urgeOpen} onClose={() => setUrgeOpen(false)} />
      <LapseReviewSheet open={lapseOpen} onClose={() => setLapseOpen(false)} />
      <ThoughtHubSheet
        open={thoughtHubOpen}
        onClose={() => setThoughtHubOpen(false)}
        thoughts={view.thoughtsSorted}
        thoughtDates={view.thoughtDates}
        onNewThought={() => {
          setThoughtHubOpen(false)
          setThoughtOpen(true)
        }}
        onDeleteThought={(id) => {
          void removeThought(id)
            .then(() => toast(ru.plan.recovery.thoughtHub.deletedToast))
            .catch(() => toast(ru.common.saveError))
        }}
        onDiscussWithCoach={discussThought}
      />
      <ThoughtRecordSheet open={thoughtOpen} onClose={() => setThoughtOpen(false)} />
      <CopingHubSheet
        open={copingHubOpen}
        onClose={() => setCopingHubOpen(false)}
        cards={view.copingCards}
        onCreateNew={() => {
          setCopingHubOpen(false)
          setReturnToCopingHub(true)
          setEditingCard(null)
          setCardEditorOpen(true)
        }}
        onOpenCard={(card) => {
          setCopingHubOpen(false)
          setViewingCard(card)
        }}
        onEditCard={(card) => {
          setCopingHubOpen(false)
          setReturnToCopingHub(true)
          setEditingCard(card)
          setCardEditorOpen(true)
        }}
        onDeleteCard={(card) => setDeletingCard(card)}
      />
      <CopingCardViewSheet
        open={viewingCard !== null}
        card={viewingCard}
        onClose={() => setViewingCard(null)}
        onBack={() => {
          setViewingCard(null)
          setCopingHubOpen(true)
        }}
        onEdit={(card) => {
          setViewingCard(null)
          setReturnToCopingHub(true)
          setEditingCard(card)
          setCardEditorOpen(true)
        }}
        onAddTask={(card) => {
          void addTask({ title: card.action, date: today(), practiceKey: 'thought' })
            .then(() => toast(ru.plan.recovery.coping.taskAddedToast))
            .catch(() => toast(ru.common.saveError))
        }}
      />
      <CopingCardEditorSheet
        open={cardEditorOpen}
        card={editingCard}
        onClose={() => {
          setCardEditorOpen(false)
          setReturnToCopingHub(false)
        }}
        onBack={returnToCopingHub ? () => {
          setCardEditorOpen(false)
          setReturnToCopingHub(false)
          setCopingHubOpen(true)
        } : undefined}
        onSave={async (data) => {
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
        }}
      />
      <ConfirmSheet
        open={deletingCard !== null}
        title={ru.plan.recovery.coping.deleteConfirmTitle(deletingCard?.title ?? '')}
        message={ru.plan.recovery.coping.deleteConfirmHint}
        confirmLabel={ru.plan.recovery.coping.deleteAction}
        danger
        onClose={() => setDeletingCard(null)}
        onConfirm={() => {
          if (deletingCard) {
            void removeCopingCard(deletingCard.id)
              .then(() => toast(ru.plan.recovery.coping.deletedToast))
              .catch(() => toast(ru.common.saveError))
          }
          setDeletingCard(null)
        }}
      />
      <RecoverySettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} focus={settingsFocus} />
    </Screen>
  )
}
