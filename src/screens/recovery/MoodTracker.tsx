import { useState } from 'react'
import { ChevronDown, ChevronUp, HeartPulse } from 'lucide-react'
import type { Reflection } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, Chip, Icon, SectionTitle, Sheet } from '../../design/components'
import { addDays, today, weekday } from '../../engine/dates'
import { reflectionsHistory } from '../../state/planView'
import { useProfileStore } from '../../state/profile'
import { useUiStore } from '../../state/ui'

const SCORES = [1, 2, 3, 4, 5] as const

type ScoreField = 'energy' | 'stress'

function ScoreRow({
  title,
  low,
  high,
  value,
  onSelect,
}: {
  title: string
  low: string
  high: string
  value: number | undefined
  onSelect(value: number): void
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between gap-1">
        <h3 className="text-body font-semibold">{title}</h3>
        {value !== undefined && <span className="text-caption text-label-secondary">{value}/5</span>}
      </div>
      <div className="flex gap-0.5">
        {SCORES.map((score) => (
          <Chip
            key={score}
            selected={value === score}
            className="min-h-[var(--stride-touch)] min-w-0 flex-1"
            aria-label={ru.plan.recovery.moodTracker.scoreAria(title, score)}
            onClick={() => onSelect(score)}
          >
            {score}
          </Chip>
        ))}
      </div>
      <div className="flex justify-between gap-1 text-caption text-label-secondary">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}

function entryMoodLabel(entry: Reflection): string {
  return ru.today.moodLabels[entry.mood - 1] ?? ru.today.moodLabels[2]
}

function formatEntryDate(date: string): string {
  return formatDate(date, Number(date.slice(0, 4)))
}

export function MoodTracker() {
  const date = today()
  const reflections = useProfileStore((s) => s.reflections)
  const recordReflection = useProfileStore((s) => s.recordReflection)
  const toast = useUiStore((s) => s.toast)
  const draft = useUiStore((s) => s.reflectionDraft)
  const setReflectionDraft = useUiStore((s) => s.setReflectionDraft)
  const clearReflectionDraft = useUiStore((s) => s.clearReflectionDraft)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)

  const reflection = reflections.find((entry) => entry.date === date) ?? null
  const todayDraft = draft?.date === date ? draft : null
  const noteText = todayDraft?.text ?? reflection?.note ?? ''
  const mood = todayDraft?.mood ?? reflection?.mood
  const energy = todayDraft?.energy ?? reflection?.energy
  const stress = todayDraft?.stress ?? reflection?.stress
  const byDate = new Map(reflections.map((entry) => [entry.date, entry]))
  const weekDates = Array.from({ length: 7 }, (_, index) => addDays(date, index - 6))
  const history = reflectionsHistory(reflections, date)

  const openEntry = () => {
    if (!todayDraft) {
      setReflectionDraft(date, reflection?.note ?? '', {
        mood: reflection?.mood,
        energy: reflection?.energy,
        stress: reflection?.stress,
      })
    }
    setSheetOpen(true)
  }

  const updateScore = (field: 'mood' | ScoreField, score: number) => {
    setReflectionDraft(date, noteText, {
      mood: field === 'mood' ? score : mood,
      energy: field === 'energy' ? score : energy,
      stress: field === 'stress' ? score : stress,
    })
  }

  const save = () => {
    if (mood === undefined) return
    const metrics: Partial<Pick<Reflection, 'energy' | 'stress'>> = {}
    if (energy !== undefined) metrics.energy = energy
    if (stress !== undefined) metrics.stress = stress
    void recordReflection(mood, noteText.trim() || null, metrics)
      .then(() => {
        clearReflectionDraft(date)
        setSheetOpen(false)
        toast(ru.plan.recovery.moodTracker.saved)
      })
      .catch(() => toast(ru.common.saveError))
  }

  return (
    <section className="flex flex-col gap-1" aria-labelledby="recovery-mood-heading">
      <SectionTitle>
        <span id="recovery-mood-heading">{ru.plan.recovery.moodTracker.title}</span>
      </SectionTitle>
      <Card className="flex flex-col gap-1.5">
        <div className="flex items-start gap-1">
          <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
            <Icon icon={HeartPulse} size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-body font-semibold">
              {reflection
                ? `${ru.today.moods[reflection.mood - 1] ?? '😐'} ${entryMoodLabel(reflection)}`
                : ru.plan.recovery.moodTracker.todayEmpty}
            </p>
            {reflection && (
              <p className="text-caption text-label-secondary">
                {ru.plan.recovery.moodTracker.value(ru.plan.recovery.moodTracker.energyTitle, reflection.energy)}
                {' · '}
                {ru.plan.recovery.moodTracker.value(ru.plan.recovery.moodTracker.stressTitle, reflection.stress)}
              </p>
            )}
            <p className="text-caption text-label-secondary">{ru.plan.recovery.moodTracker.hint}</p>
          </div>
        </div>
        <div className="flex justify-end">
          <Button variant="secondary" className="px-2" onClick={openEntry}>
            {reflection ? ru.plan.recovery.moodTracker.edit : ru.plan.recovery.moodTracker.add}
          </Button>
        </div>

        <div className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.moodTracker.weekTitle}</p>
            <p className="text-caption text-label-secondary">{ru.plan.recovery.moodTracker.weekLegend}</p>
          </div>
          <div className="grid grid-cols-7 gap-0.5" aria-label={ru.plan.recovery.moodTracker.weekTitle}>
            {weekDates.map((day) => {
              const entry = byDate.get(day)
              const moodEmoji = entry ? ru.today.moods[entry.mood - 1] ?? ru.today.moods[2] : '·'
              return (
                <div
                  key={day}
                  role="group"
                  aria-label={ru.plan.recovery.moodTracker.weekDayAria(
                    ru.weekdaysShort[weekday(day) - 1],
                    entry ? `${moodEmoji} ${entryMoodLabel(entry)}` : ru.plan.recovery.moodTracker.todayEmpty,
                    entry?.energy,
                    entry?.stress,
                  )}
                  className={[
                    'flex min-w-0 flex-col items-center gap-0.25 rounded-button px-0.25 py-0.5',
                    day === date ? 'bg-accent-soft ring-1 ring-accent/40' : 'bg-card-raised',
                  ].join(' ')}
                >
                  <span aria-hidden="true" className="text-caption text-label-secondary">{ru.weekdaysShort[weekday(day) - 1]}</span>
                  <span aria-hidden="true" className={['text-body font-bold tabular-nums', day === date ? 'text-accent' : ''].join(' ')}>{Number(day.slice(-2))}</span>
                  <span aria-hidden="true" className={['min-h-[1.4rem] text-[length:var(--stride-text-emoji)] leading-tight', entry ? '' : 'text-label-secondary opacity-50'].join(' ')}>{moodEmoji}</span>
                  {/* Пустой день: оценки не печатаем «—/—», но место держим, чтобы столбцы были ровными */}
                  <span aria-hidden="true" className={['text-caption tabular-nums text-label-secondary', entry ? '' : 'invisible'].join(' ')}>
                    {ru.plan.recovery.moodTracker.weekScores(entry?.energy, entry?.stress)}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {history.length > 0 ? (
          <>
            <button
              type="button"
              className="touch flex min-h-[var(--stride-touch)] items-center justify-between gap-1 border-t border-separator pt-0.5 text-left text-caption font-semibold text-accent"
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((open) => !open)}
            >
              <span>{historyOpen ? ru.plan.recovery.moodTracker.historyHide : ru.plan.recovery.moodTracker.historyShow}</span>
              <span className="flex items-center gap-0.5 text-label-secondary">
                {history.length}
                <Icon icon={historyOpen ? ChevronUp : ChevronDown} size={18} />
              </span>
            </button>
            {historyOpen && (
              <ol className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
                {history.map((entry) => (
                  <li key={entry.date} className="flex flex-col gap-0.25 rounded-button bg-background px-1 py-0.75">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-caption font-semibold">{formatEntryDate(entry.date)}</span>
                      <span className="text-caption text-label-secondary">
                        {ru.plan.recovery.moodTracker.moodValue(entryMoodLabel(entry), entry.mood)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-1 text-caption text-label-secondary">
                      <span>{ru.plan.recovery.moodTracker.value(ru.plan.recovery.moodTracker.energyTitle, entry.energy)}</span>
                      <span>{ru.plan.recovery.moodTracker.value(ru.plan.recovery.moodTracker.stressTitle, entry.stress)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </>
        ) : (
          <p className="text-caption text-label-secondary">{ru.plan.recovery.moodTracker.historyEmpty}</p>
        )}
        <p className="text-caption text-label-secondary">{ru.plan.recovery.moodTracker.syncInfo}</p>
      </Card>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} label={ru.plan.recovery.moodTracker.title}>
        <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
          <div>
            <h2 className="text-title font-bold">{ru.plan.recovery.moodTracker.title}</h2>
            <p className="text-caption text-label-secondary">{ru.plan.recovery.moodTracker.scaleHint}</p>
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-1">
              <h3 className="text-body font-semibold">{ru.plan.recovery.moodTracker.moodScaleTitle}</h3>
              {mood !== undefined && (
                <span className="text-caption text-label-secondary">
                  {ru.today.moodLabels[mood - 1] ?? ru.today.moodLabels[2]}
                </span>
              )}
            </div>
            <div className="flex gap-0.5">
              {ru.today.moods.map((emoji, index) => {
                const score = index + 1
                return (
                  <Chip
                    key={score}
                    selected={mood === score}
                    className="min-h-[var(--stride-touch)] min-w-0 flex-1"
                    aria-label={ru.plan.recovery.moodTracker.scoreAria(ru.today.moodLabels[index], score)}
                    onClick={() => updateScore('mood', score)}
                  >
                    <span className="text-[length:var(--stride-text-emoji)] leading-none">{emoji}</span>
                  </Chip>
                )
              })}
            </div>
          </div>

          <ScoreRow
            title={ru.plan.recovery.moodTracker.energyTitle}
            low={ru.plan.recovery.moodTracker.energyLow}
            high={ru.plan.recovery.moodTracker.energyHigh}
            value={energy}
            onSelect={(score) => updateScore('energy', score)}
          />
          <ScoreRow
            title={ru.plan.recovery.moodTracker.stressTitle}
            low={ru.plan.recovery.moodTracker.stressLow}
            high={ru.plan.recovery.moodTracker.stressHigh}
            value={stress}
            onSelect={(score) => updateScore('stress', score)}
          />

          <label className="flex flex-col gap-0.5 text-caption font-semibold">
            {ru.plan.recovery.moodTracker.noteLabel}
            <textarea
              className="field min-h-16 resize-y bg-background text-body font-normal"
              value={noteText}
              onChange={(event) =>
                setReflectionDraft(date, event.target.value, { mood, energy, stress })
              }
              placeholder={ru.plan.recovery.moodTracker.notePlaceholder}
              maxLength={500}
            />
          </label>
          <Button onClick={save} disabled={mood === undefined}>
            {ru.common.done}
          </Button>
        </div>
      </Sheet>
    </section>
  )
}
