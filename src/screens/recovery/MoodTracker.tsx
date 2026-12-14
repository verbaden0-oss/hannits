import { useState } from 'react'
import { motion } from 'framer-motion'
import { HeartPulse } from 'lucide-react'
import type { Reflection } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, Chip, Disclosure, Icon, MoodFace, moodColor, SectionTitle, Sheet } from '../../design/components'
import { hapticSelection } from '../../design/haptics'
import { useMotion } from '../../design/motion'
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

/** «Самочувствие»: отметка за сегодня, неделя в лицах и история. Пока за 7 дней нет отметок — только короткое приглашение. */
export function MoodTracker() {
  const copy = ru.plan.recovery.moodTracker
  const m = useMotion()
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
  const hasWeek = weekDates.some((day) => byDate.has(day))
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
        toast(copy.saved)
      })
      .catch(() => toast(ru.common.saveError))
  }

  return (
    <section className="flex flex-col gap-1" aria-labelledby="recovery-mood-heading">
      <SectionTitle>
        <span id="recovery-mood-heading">{copy.title}</span>
      </SectionTitle>
      <Card className="flex flex-col gap-1.5">
        {/* Крупный шрифт: кнопка уходит под текст */}
        <div className="flex flex-wrap items-center gap-1">
          {reflection ? (
            <MoodFace score={reflection.mood} size="var(--stride-list-icon)" />
          ) : (
            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
              <Icon icon={HeartPulse} size={20} />
            </span>
          )}
          <div className="min-w-[calc(var(--stride-text-body)*8)] flex-1">
            <p className="text-body font-semibold">{reflection ? entryMoodLabel(reflection) : copy.todayEmpty}</p>
            <p className="text-caption text-label-secondary">
              {reflection ? (
                <>
                  {copy.value(copy.energyTitle, reflection.energy)}
                  {' · '}
                  {copy.value(copy.stressTitle, reflection.stress)}
                </>
              ) : history.length > 0 ? (
                copy.hint
              ) : (
                copy.historyEmpty
              )}
            </p>
          </div>
          <Button variant="secondary" size="small" className="ml-auto" onClick={openEntry}>
            {reflection ? copy.edit : copy.add}
          </Button>
        </div>

        {/* Пустую неделю не рисуем: семь колонок без отметок ничего не говорят */}
        {hasWeek && (
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-1">
              <p className="text-caption font-semibold text-label-secondary">{copy.weekTitle}</p>
              <p className="text-caption text-label-secondary">{copy.weekLegend}</p>
            </div>
            <div className="grid grid-cols-7 gap-0.5" role="group" aria-label={copy.weekTitle}>
              {weekDates.map((day) => {
                const entry = byDate.get(day)
                const dayName = ru.weekdaysShort[weekday(day) - 1]
                return (
                  <div
                    key={day}
                    role="group"
                    aria-label={copy.weekDayAria(
                      dayName,
                      entry ? entryMoodLabel(entry) : copy.dayEmpty,
                      entry?.energy,
                      entry?.stress,
                    )}
                    className={[
                      'flex min-w-0 flex-col items-center gap-0.25 rounded-button px-0.25 py-0.5',
                      day === date ? 'bg-accent-soft ring-1 ring-accent/40' : 'bg-card-raised',
                    ].join(' ')}
                  >
                    <span aria-hidden="true" className="text-caption text-label-secondary">{dayName}</span>
                    <span aria-hidden="true" className={['text-body font-bold tabular-nums', day === date ? 'text-accent' : ''].join(' ')}>{Number(day.slice(-2))}</span>
                    {entry ? (
                      <MoodFace score={entry.mood} />
                    ) : (
                      <span aria-hidden="true" className="flex size-[var(--stride-text-emoji)] items-center justify-center">
                        <span className="size-0.5 rounded-full bg-label-secondary/50" />
                      </span>
                    )}
                    {/* Пустой день: оценки не печатаем «—/—», но место держим, чтобы столбцы были ровными */}
                    <span aria-hidden="true" className={['text-caption tabular-nums text-label-secondary', entry ? '' : 'invisible'].join(' ')}>
                      {copy.weekScores(entry?.energy, entry?.stress)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </Card>

      {history.length > 0 && (
        <Disclosure
          open={historyOpen}
          onToggle={() => setHistoryOpen((open) => !open)}
          controls="recovery-mood-history"
          label={historyOpen ? copy.historyHide : copy.historyShow(history.length)}
        />
      )}
      {history.length > 0 && historyOpen && (
        <Card id="recovery-mood-history" padding={1}>
          <ol className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
            {history.map((entry) => (
              <li key={entry.date} className="flex items-center gap-1 rounded-button bg-inset px-1 py-0.75">
                <MoodFace score={entry.mood} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.25">
                  <div className="flex flex-wrap items-center justify-between gap-x-1">
                    <span className="text-caption font-semibold">{formatEntryDate(entry.date)}</span>
                    <span className="text-caption text-label-secondary">{copy.moodValue(entryMoodLabel(entry), entry.mood)}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-1 text-caption text-label-secondary">
                    <span>{copy.value(copy.energyTitle, entry.energy)}</span>
                    <span>{copy.value(copy.stressTitle, entry.stress)}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} label={copy.title}>
        <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
          <div>
            <h2 className="text-title font-bold">{copy.title}</h2>
            <p className="text-caption text-label-secondary">{copy.scaleHint}</p>
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-1">
              <h3 className="text-body font-semibold">{copy.moodScaleTitle}</h3>
              {mood !== undefined && (
                <span className="text-caption text-label-secondary">
                  {ru.today.moodLabels[mood - 1] ?? ru.today.moodLabels[2]}
                </span>
              )}
            </div>
            <div className="flex gap-0.5">
              {/* Не Chip: на его акцентной заливке лицо «Нормально» того же цвета не видно */}
              {SCORES.map((score) => (
                <motion.button
                  key={score}
                  type="button"
                  aria-pressed={mood === score}
                  aria-label={copy.scoreAria(ru.today.moodLabels[score - 1], score)}
                  whileTap={m.press.whileTap}
                  transition={m.spring}
                  onTapStart={() => hapticSelection()}
                  onClick={() => updateScore('mood', score)}
                  // Рамка и фон выбранного — цвета самого настроения, как в дневнике
                  style={mood === score ? { color: moodColor(score) } : undefined}
                  className={[
                    'touch flex min-w-0 flex-1 items-center justify-center rounded-button py-1 transition-colors',
                    mood === score ? 'bg-current/15 ring-2 ring-current' : 'control-soft bg-fill',
                  ].join(' ')}
                >
                  <MoodFace score={score} />
                </motion.button>
              ))}
            </div>
          </div>

          <ScoreRow
            title={copy.energyTitle}
            low={copy.energyLow}
            high={copy.energyHigh}
            value={energy}
            onSelect={(score) => updateScore('energy', score)}
          />
          <ScoreRow
            title={copy.stressTitle}
            low={copy.stressLow}
            high={copy.stressHigh}
            value={stress}
            onSelect={(score) => updateScore('stress', score)}
          />

          <label className="flex flex-col gap-0.5 text-caption font-semibold">
            {copy.noteLabel}
            <textarea
              className="field min-h-16 resize-y bg-inset text-body font-normal"
              value={noteText}
              onChange={(event) =>
                setReflectionDraft(date, event.target.value, { mood, energy, stress })
              }
              placeholder={copy.notePlaceholder}
              maxLength={500}
            />
          </label>
          <Button onClick={save} disabled={mood === undefined}>
            {ru.common.done}
          </Button>
          <p className="text-caption text-label-secondary">{copy.syncInfo}</p>
        </div>
      </Sheet>
    </section>
  )
}
