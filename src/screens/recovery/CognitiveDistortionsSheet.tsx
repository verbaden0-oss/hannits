/*
 * Copy is kept in ru.munger.trainer; tendency names and examples live in ru.munger.tendencies.
 * Required copy keys: title, tileTitle, tileMeta, browseIntro, groupTitles, emptyCatalog, detailTitle,
 * curatedExampleTitle, fictionalExampleButton, fictionalExampleLoading,
 * fictionalExampleTitle, fictionalExampleOffline, fictionalExampleError,
 * quizTitle, quizIntro, quizEmpty, questionProgress (current: number, total: number),
 * answerPrompt, correctFeedback, incorrectFeedback, explanationTitle, nextQuestion,
 * finishQuiz, finishTitle, finishDescription, finishButton, completionError,
 * retryCompletion, savingPractice, completionSaved, completionSavedButton, learningNote, backToCatalog, scenarioTitle, reflectionTitle,
 * selectTendencyAria (name: string), answerAria (name: string),
 * generateExampleAria, quizOptionAria (name: string), answerStatusAria.
 */
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Brain, Check, CircleHelp, Lightbulb, RotateCcw, Sparkles } from 'lucide-react'
import {
  MUNGER_TENDENCY_GROUPS,
  type MungerTendencyGroup,
  type MungerTendencyId,
} from '../../engine/coach/munger-tendencies'
import { MUNGER_TENDENCY_ICONS } from './mungerTendencyIcons'
import type { GeneratedMungerExample, MungerQuizQuestion } from '../../engine/mungerTraining'
import { ru } from '../../content/ru'
import { Button, Card, Chip, Icon, Sheet } from '../../design/components'

export type { MungerTendencyId } from '../../engine/coach/munger-tendencies'

export interface MungerTrainingItem {
  id: MungerTendencyId
  name: string
  hint: string
  example: string
}

export type { GeneratedMungerExample, MungerQuizQuestion } from '../../engine/mungerTraining'

export interface CognitiveDistortionsSheetProps {
  open: boolean
  onClose: () => void
  catalog: readonly MungerTrainingItem[]
  questions: readonly MungerQuizQuestion[]
  onComplete: () => Promise<void>
  onGenerateExample: (id: MungerTendencyId) => Promise<GeneratedMungerExample | null>
  aiAvailable: boolean
}

type SheetCopy = {
  title: string
  tileTitle: string
  tileMeta: (rounds: number) => string
  browseIntro: string
  groupTitles: Record<MungerTendencyGroup, string>
  emptyCatalog: string
  detailTitle: string
  curatedExampleTitle: string
  fictionalExampleButton: string
  fictionalExampleLoading: string
  fictionalExampleTitle: string
  fictionalExampleOffline: string
  fictionalExampleError: string
  quizTitle: string
  quizIntro: string
  quizEmpty: string
  questionProgress: (current: number, total: number) => string
  answerPrompt: string
  correctFeedback: string
  incorrectFeedback: string
  explanationTitle: string
  nextQuestion: string
  finishQuiz: string
  finishTitle: string
  finishDescription: string
  finishButton: string
  completionError: string
  retryCompletion: string
  savingPractice: string
  completionSaved: string
  completionSavedButton: string
  learningNote: string
  backToCatalog: string
  scenarioTitle: string
  reflectionTitle: string
  selectTendencyAria: (name: string) => string
  answerAria: (name: string) => string
  generateExampleAria: string
  quizOptionAria: (name: string) => string
  answerStatusAria: string
}

type View = 'browse' | 'detail' | 'quiz' | 'complete'
type GeneratedState = 'idle' | 'loading' | 'error' | 'offline'

const TENDENCY_GROUP_ORDER: readonly MungerTendencyGroup[] = [
  'motivation',
  'beliefs',
  'social',
  'perception',
  'learning',
]

const GROUP_STYLES: Record<MungerTendencyGroup, { tile: string; icon: string }> = {
  motivation: { tile: 'bg-accent/5', icon: 'bg-accent/15 text-accent' },
  beliefs: { tile: 'bg-ring-blue/5', icon: 'bg-ring-blue/15 text-ring-blue-label' },
  social: { tile: 'bg-ring-green/5', icon: 'bg-ring-green/15 text-ring-green-label' },
  perception: { tile: 'bg-warning/5', icon: 'bg-warning/15 text-warning' },
  learning: { tile: 'bg-fill/40', icon: 'bg-fill text-label-secondary' },
}

const copy = ru.munger.trainer satisfies SheetCopy

/** Самостоятельная шторка обучения: просмотр примеров и короткая проверка понимания. */
export function CognitiveDistortionsSheet({
  open,
  onClose,
  catalog,
  questions,
  onComplete,
  onGenerateExample,
  aiAvailable,
}: CognitiveDistortionsSheetProps) {
  const [view, setView] = useState<View>('browse')
  const [selectedId, setSelectedId] = useState<MungerTendencyId | null>(null)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answerId, setAnswerId] = useState<MungerTendencyId | null>(null)
  const [generated, setGenerated] = useState<GeneratedMungerExample | null>(null)
  const [generatedState, setGeneratedState] = useState<GeneratedState>('idle')
  const [finishing, setFinishing] = useState(false)
  const [completionFailed, setCompletionFailed] = useState(false)
  const [completionSaved, setCompletionSaved] = useState(false)
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )

  const itemById = useMemo(
    () => new Map(catalog.map((item) => [item.id, item])),
    [catalog],
  )
  const selectedItem = selectedId ? itemById.get(selectedId) : undefined
  const currentQuestion = questions[questionIndex]
  const isAnswered = answerId !== null

  useEffect(() => {
    if (!open) return
    const updateOnline = () => setIsOnline(navigator.onLine)
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
    }
  }, [open])

  useEffect(() => {
    if (open) return
    setView('browse')
    setSelectedId(null)
    setQuestionIndex(0)
    setAnswerId(null)
    setGenerated(null)
    setGeneratedState('idle')
    setFinishing(false)
    setCompletionFailed(false)
    setCompletionSaved(false)
  }, [open])

  const back = () => {
    if (view === 'detail') {
      setView('browse')
      setSelectedId(null)
      setGenerated(null)
      setGeneratedState('idle')
    } else if (view === 'quiz') {
      setView('browse')
      setAnswerId(null)
    } else if (view === 'complete') {
      setView('browse')
    }
  }

  const openDetail = (id: MungerTendencyId) => {
    setSelectedId(id)
    setGenerated(null)
    setGeneratedState('idle')
    setView('detail')
  }

  const requestFictionalExample = async () => {
    if (!selectedId || generatedState === 'loading') return
    if (!isOnline) {
      setGeneratedState('offline')
      return
    }
    setGeneratedState('loading')
    setGenerated(null)
    try {
      const result = await onGenerateExample(selectedId)
      if (result) {
        setGenerated(result)
        setGeneratedState('idle')
      } else {
        setGeneratedState(isOnline ? 'error' : 'offline')
      }
    } catch {
      setGeneratedState(navigator.onLine ? 'error' : 'offline')
    }
  }

  const beginQuiz = () => {
    setQuestionIndex(0)
    setAnswerId(null)
    setCompletionFailed(false)
    setCompletionSaved(false)
    setView('quiz')
  }

  const advanceQuiz = () => {
    if (!isAnswered) return
    if (questionIndex < questions.length - 1) {
      setQuestionIndex((index) => index + 1)
      setAnswerId(null)
      return
    }
    setView('complete')
  }

  const completeExercise = async () => {
    if (finishing) return
    setFinishing(true)
    setCompletionFailed(false)
    try {
      await onComplete()
      setCompletionSaved(true)
    } catch {
      setCompletionFailed(true)
    } finally {
      setFinishing(false)
    }
  }

  const renderTileGroup = (group: MungerTendencyGroup) => {
    const ids = MUNGER_TENDENCY_GROUPS[group]
    const title = copy.groupTitles[group]
    const style = GROUP_STYLES[group]
    const items = ids.map((id) => itemById.get(id)).filter((item): item is MungerTrainingItem => Boolean(item))
    if (!items.length) return null
    return (
      <section key={group} className="flex flex-col gap-1.5" aria-label={title}>
        <h3 className="px-0.5 text-caption font-semibold uppercase tracking-wide text-label-secondary">
          {title}
        </h3>
        <div className="grid grid-cols-2 gap-1">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openDetail(item.id)}
              aria-label={copy.selectTendencyAria(item.name)}
              className={[
                'surface flex min-h-[var(--stride-tile-compact)] flex-col items-start justify-between rounded-tile p-1.5 text-left',
                'transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
                'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
                style.tile,
              ].join(' ')}
            >
              <span className={[
                'flex size-[var(--stride-list-icon)] items-center justify-center rounded-full',
                style.icon,
              ].join(' ')}>
                <Icon icon={MUNGER_TENDENCY_ICONS[item.id]} size={19} />
              </span>
              <span className="mt-1 line-clamp-2 text-body font-semibold">{item.name}</span>
              <span className="mt-0.5 line-clamp-2 text-caption text-label-secondary">{item.hint}</span>
            </button>
          ))}
        </div>
      </section>
    )
  }

  const answerLabel = (id: MungerTendencyId) =>
    itemById.get(id)?.name ?? ru.munger.tendencies[id]?.name ?? id

  const isCorrect = currentQuestion && answerId === currentQuestion.correctId

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onBack={view === 'browse' ? undefined : back}
      label={copy.title}
      fullScreen
    >
      <div className="flex min-h-full flex-col gap-2 px-2 pb-3">
        <header className="flex flex-col gap-0.5 pt-1">
          <div className="flex items-center gap-1 text-accent">
            <Icon icon={Brain} size={20} />
            <span className="text-caption font-semibold uppercase tracking-wide">{copy.title}</span>
          </div>
          <h2 className="text-title font-bold">
            {view === 'detail' ? selectedItem?.name ?? copy.detailTitle
              : view === 'quiz' ? copy.quizTitle
                : view === 'complete' ? copy.finishTitle
                  : copy.title}
          </h2>
        </header>

        {view === 'browse' && (
          <div className="flex flex-col gap-2">
            <p className="text-body leading-relaxed text-label-secondary">{copy.browseIntro}</p>
            {catalog.length === 0 ? (
              <Card className="flex items-start gap-1.5 bg-accent/5">
                <Icon icon={CircleHelp} size={20} className="mt-0.5 shrink-0 text-accent" />
                <p className="text-body text-label-secondary">{copy.emptyCatalog}</p>
              </Card>
            ) : (
              <>
                {TENDENCY_GROUP_ORDER.map(renderTileGroup)}
              </>
            )}
            <Card className="flex items-start gap-1.5 bg-fill/40">
              <Icon icon={Lightbulb} size={20} className="mt-0.5 shrink-0 text-accent" />
              <p className="text-caption leading-relaxed text-label-secondary">{copy.learningNote}</p>
            </Card>
            <Button
              variant="secondary"
              className="min-h-[var(--stride-touch)]"
              disabled={questions.length === 0}
              onClick={beginQuiz}
            >
              <Icon icon={CircleHelp} size={18} />
              {copy.quizTitle}
              <Icon icon={ArrowRight} size={17} />
            </Button>
          </div>
        )}

        {view === 'detail' && (
          <div className="flex flex-col gap-1.5">
            {selectedItem ? (
              <>
                <Card className="flex flex-col gap-1 bg-accent/5">
                  <span className="text-caption font-semibold uppercase tracking-wide text-accent">{copy.detailTitle}</span>
                  <p className="text-body leading-relaxed">{selectedItem.hint}</p>
                </Card>
                <Card className="flex flex-col gap-1">
                  <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">{copy.curatedExampleTitle}</span>
                  <p className="text-body leading-relaxed">{selectedItem.example}</p>
                </Card>

                {aiAvailable && (
                  <Button
                    variant="secondary"
                    className="min-h-[var(--stride-touch)]"
                    disabled={generatedState === 'loading'}
                    aria-label={copy.generateExampleAria}
                    onClick={requestFictionalExample}
                  >
                    <Icon icon={Sparkles} size={18} />
                    {generatedState === 'loading' ? copy.fictionalExampleLoading : copy.fictionalExampleButton}
                  </Button>
                )}

                {generatedState === 'loading' && (
                  <Card aria-live="polite" className="flex flex-col gap-1.5">
                    <div className="h-4 w-3/4 animate-pulse rounded-full bg-fill motion-reduce:animate-none" />
                    <div className="h-3 w-1/2 animate-pulse rounded-full bg-fill motion-reduce:animate-none" />
                    <div className="h-12 w-full animate-pulse rounded-button bg-fill motion-reduce:animate-none" />
                  </Card>
                )}
                {generatedState === 'offline' && (
                  <Card role="status" className="border border-separator/40 bg-fill/30">
                    <p className="text-caption leading-relaxed text-label-secondary">{copy.fictionalExampleOffline}</p>
                  </Card>
                )}
                {generatedState === 'error' && (
                  <Card role="status" className="border border-warning/30 bg-warning/5">
                    <p className="text-caption leading-relaxed text-label-secondary">{copy.fictionalExampleError}</p>
                  </Card>
                )}
                {generated && (
                  <Card className="flex flex-col gap-1.5 border border-accent/20 bg-accent/5">
                    <span className="text-caption font-semibold uppercase tracking-wide text-accent">{copy.fictionalExampleTitle}</span>
                    <div>
                      <span className="text-caption font-semibold text-label-secondary">{copy.scenarioTitle}</span>
                      <p className="text-body leading-relaxed">{generated.scenario}</p>
                    </div>
                    <div>
                      <span className="text-caption font-semibold text-label-secondary">{copy.reflectionTitle}</span>
                      <p className="text-body leading-relaxed">{generated.reflectionPrompt}</p>
                    </div>
                  </Card>
                )}
                <Button onClick={beginQuiz} disabled={questions.length === 0}>
                  <Icon icon={CircleHelp} size={18} />
                  {copy.quizTitle}
                  <Icon icon={ArrowRight} size={17} />
                </Button>
              </>
            ) : (
              <Card>{copy.emptyCatalog}</Card>
            )}
          </div>
        )}

        {view === 'quiz' && (
          <div className="flex flex-col gap-1.5">
            <p className="text-caption leading-relaxed text-label-secondary">{copy.quizIntro}</p>
            {!currentQuestion ? (
              <Card>{copy.quizEmpty}</Card>
            ) : (
              <>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-caption font-semibold text-label-secondary">
                    {copy.questionProgress(questionIndex + 1, questions.length)}
                  </span>
                  <div className="flex gap-0.5" aria-hidden="true">
                    {questions.map((question, index) => (
                      <span key={question.id} className={`h-1.5 w-5 rounded-full ${index <= questionIndex ? 'bg-accent' : 'bg-fill'}`} />
                    ))}
                  </div>
                </div>
                <Card className="bg-accent/5">
                  <p className="text-body font-semibold leading-relaxed">{currentQuestion.prompt}</p>
                </Card>
                <p className="text-caption font-semibold text-label-secondary">{copy.answerPrompt}</p>
                <div className="flex flex-col gap-0.5" role="group" aria-label={copy.answerStatusAria}>
                  {currentQuestion.options.map((id) => {
                    const picked = answerId === id
                    const correctOption = isAnswered && id === currentQuestion.correctId
                    const incorrectPicked = picked && answerId !== currentQuestion.correctId
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-label={copy.quizOptionAria(answerLabel(id))}
                        aria-pressed={picked}
                        onClick={() => !isAnswered && setAnswerId(id)}
                        disabled={isAnswered}
                        className={[
                          'flex min-h-[var(--stride-touch)] items-center justify-between gap-1 rounded-card border px-1.5 py-1 text-left text-body font-medium',
                          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default',
                          correctOption ? 'border-success bg-success/10 text-success' : '',
                          incorrectPicked ? 'border-warning bg-warning/10 text-warning' : '',
                          !correctOption && !incorrectPicked ? 'border-separator/40 bg-card' : '',
                        ].join(' ')}
                      >
                        <span>{answerLabel(id)}</span>
                        {correctOption && <Icon icon={Check} size={18} />}
                      </button>
                    )
                  })}
                </div>
                {isAnswered && (
                  <Card
                    role="status"
                    aria-live="polite"
                    className={isCorrect ? 'border border-success/30 bg-success/5' : 'border border-accent/20 bg-accent/5'}
                  >
                    <p className="text-body font-semibold">
                      {isCorrect ? copy.correctFeedback : copy.incorrectFeedback}
                    </p>
                    <p className="mt-0.5 text-caption font-semibold text-label-secondary">{copy.explanationTitle}</p>
                    <p className="text-body leading-relaxed">{currentQuestion.explanation}</p>
                  </Card>
                )}
                {isAnswered && (
                  <Button onClick={advanceQuiz}>
                    {questionIndex === questions.length - 1 ? copy.finishQuiz : copy.nextQuestion}
                    <Icon icon={ArrowRight} size={17} />
                  </Button>
                )}
              </>
            )}
          </div>
        )}

        {view === 'complete' && (
          <div className="flex flex-col gap-1.5">
            <Card className="flex flex-col items-center gap-1.5 bg-accent/5 py-3 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-accent/15 text-accent">
                <Icon icon={Check} size={24} />
              </span>
              <h3 className="text-title font-bold">{copy.finishTitle}</h3>
              <p className="text-body leading-relaxed text-label-secondary">{copy.finishDescription}</p>
            </Card>
            {completionFailed && (
              <Card role="alert" className="border border-warning/30 bg-warning/5">
                <p className="text-body leading-relaxed">{copy.completionError}</p>
              </Card>
            )}
            {completionSaved && (
              <Card role="status" className="border border-success/30 bg-success/5">
                <p className="text-body leading-relaxed">{copy.completionSaved}</p>
              </Card>
            )}
            <Button onClick={completeExercise} disabled={finishing || completionSaved}>
              {finishing
                ? copy.savingPractice
                : completionFailed
                  ? <><Icon icon={RotateCcw} size={17} />{copy.retryCompletion}</>
                  : completionSaved
                    ? copy.completionSavedButton
                    : copy.finishButton}
            </Button>
            <Chip className="self-center" onClick={() => setView('browse')}>
              {copy.backToCatalog}
            </Chip>
          </div>
        )}
      </div>
    </Sheet>
  )
}
