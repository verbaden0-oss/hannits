import { useState } from 'react'
import { ChevronDown, ChevronUp, Save } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Chip, Icon, Sheet } from '../../design/components'
import { currentTime, today } from '../../engine/dates'
import { MAX_JOURNAL_TAG_LENGTH, addJournalTag, cleanJournalTag, toggleJournalTag } from '../../engine/journal'
import type { JournalDraft, JournalEntry, JournalScore } from '../../state/journal'
import { MoodPicker } from './MoodPicker'
import { JOURNAL_TEMPLATES, isTemplateTag, isUntouchedTemplate, type JournalTemplateKey } from './templates'

const SCORES: readonly JournalScore[] = [1, 2, 3, 4, 5]
const TITLE_LENGTH = 120
/** Предел сервера: длиннее он не примет. */
const BODY_LENGTH = 20_000

/** С чего открыть форму: правка записи, заготовка или выбранное настроение. */
export interface JournalComposerStart {
  entry?: JournalEntry
  template?: JournalTemplateKey
  mood?: JournalScore
}

function ScoreRow({ label, value, onSelect }: {
  label: string
  value: JournalScore | null
  onSelect: (value: JournalScore | null) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-1">
      <span className="text-caption font-medium text-label-secondary">{label}</span>
      <div className="flex">
        {SCORES.map((score) => (
          <Chip
            key={score}
            selected={value === score}
            aria-label={ru.journal.scoreAria(label, score)}
            className="text-caption tabular-nums"
            onClick={() => onSelect(value === score ? null : score)}
          >
            {score}
          </Chip>
        ))}
      </div>
    </div>
  )
}

/** Форма записи. Состояние живёт до закрытия: экран монтирует форму заново на каждое открытие (key). */
export function JournalComposer({ open, start, onClose, onSave }: {
  open: boolean
  start: JournalComposerStart
  onClose: () => void
  onSave: (draft: JournalDraft) => Promise<void>
}) {
  const { entry } = start
  const initialTemplate = start.template ? ru.journal.templates[start.template] : null
  // Номер записи — с самого начала: повтор после обрыва связи обновит её, а не создаст вторую.
  const [id] = useState(() => entry?.id ?? crypto.randomUUID())
  const [date, setDate] = useState(() => entry?.date || today())
  const [time, setTime] = useState(() => entry?.time || currentTime())
  const [title, setTitle] = useState(entry?.title ?? '')
  const [body, setBody] = useState<string>(entry?.body ?? initialTemplate?.prefill ?? '')
  const [mood, setMood] = useState<JournalScore | null>(entry?.mood ?? start.mood ?? null)
  const [energy, setEnergy] = useState<JournalScore | null>(entry?.energy ?? null)
  const [stress, setStress] = useState<JournalScore | null>(entry?.stress ?? null)
  const [tags, setTags] = useState<string[]>(entry?.tags ?? (initialTemplate ? [initialTemplate.tag] : []))
  const [tagDraft, setTagDraft] = useState('')
  const [template, setTemplate] = useState<JournalTemplateKey | null>(start.template ?? null)
  const [detailsOpen, setDetailsOpen] = useState(Boolean(entry && (entry.energy || entry.stress || entry.tags.length > 0)))
  const [saving, setSaving] = useState(false)

  const heading = entry ? ru.journal.editEntry : template ? ru.journal.templates[template].title : ru.journal.newEntry
  const shownTags = [...new Set<string>([...ru.journal.presetTags, ...tags])]

  const pickTemplate = (key: JournalTemplateKey) => {
    const next = template === key ? null : key
    const kept = tags.flatMap((tag) => (isTemplateTag(tag) ? [] : [tag]))
    if (isUntouchedTemplate(body)) setBody(next ? ru.journal.templates[next].prefill : '')
    setTags(next ? addJournalTag(kept, ru.journal.templates[next].tag) : kept)
    setTemplate(next)
  }

  const addTag = () => {
    setTags(addJournalTag(tags, tagDraft))
    setTagDraft('')
  }

  const save = async () => {
    if (!body.trim() || saving) return
    setSaving(true)
    try {
      await onSave({
        id,
        date,
        time,
        title: title.trim(),
        body: body.trim(),
        mood,
        energy,
        stress,
        tags: addJournalTag(tags, tagDraft),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label={entry ? ru.journal.editEntry : ru.journal.newEntry}
      footer={
        <Button onClick={() => void save()} disabled={!body.trim() || saving} className="w-full">
          <Icon icon={Save} size={17} />
          {saving ? ru.journal.saving : entry ? ru.journal.saveEdit : ru.journal.save}
        </Button>
      }
    >
      <div className="flex flex-col gap-2 px-2 pb-2">
        <h2 className="text-title font-bold">{heading}</h2>

        {!entry && (
          <div className="no-scrollbar -mx-2 flex shrink-0 gap-1 overflow-x-auto px-2">
            {JOURNAL_TEMPLATES.map(({ key }) => (
              <TemplateChip key={key} selected={template === key} onClick={() => pickTemplate(key)}>
                {ru.journal.templates[key].title}
              </TemplateChip>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-label-secondary">{ru.journal.moodTitle}</span>
          <MoodPicker value={mood} onPick={(score) => setMood(mood === score ? null : score)} />
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={ru.journal.titlePlaceholder}
          aria-label={ru.journal.titleLabel}
          maxLength={TITLE_LENGTH}
          className="field bg-background font-semibold"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={template ? ru.journal.templates[template].hint : ru.journal.bodyPlaceholder}
          aria-label={ru.journal.bodyLabel}
          rows={7}
          maxLength={BODY_LENGTH}
          autoFocus
          className="field shrink-0 resize-y bg-background leading-relaxed"
        />

        <button
          type="button"
          onClick={() => setDetailsOpen(!detailsOpen)}
          aria-expanded={detailsOpen}
          className="touch flex items-center justify-between gap-1 rounded-button bg-background px-1.5 text-left text-caption font-semibold text-label-secondary"
        >
          <span>{ru.journal.details}</span>
          <Icon icon={detailsOpen ? ChevronUp : ChevronDown} size={16} />
        </button>

        {detailsOpen && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col rounded-card bg-background px-1.5 py-0.5">
              <ScoreRow label={ru.journal.energy} value={energy} onSelect={setEnergy} />
              <ScoreRow label={ru.journal.stress} value={stress} onSelect={setStress} />
            </div>
            <div className="flex flex-wrap gap-x-1 rounded-card bg-background px-1.5 py-0.5">
              {shownTags.map((tag) => (
                <Chip
                  key={tag}
                  selected={tags.includes(tag)}
                  onClick={() => setTags(toggleJournalTag(tags, tag))}
                  className="max-w-full text-caption"
                >
                  <span className="truncate">{ru.journal.tag(tag)}</span>
                </Chip>
              ))}
            </div>
            <div className="flex gap-1">
              <input
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  e.preventDefault()
                  addTag()
                }}
                placeholder={ru.journal.tagPlaceholder}
                aria-label={ru.journal.tagLabel}
                maxLength={MAX_JOURNAL_TAG_LENGTH}
                className="field min-w-0 flex-1 bg-background"
              />
              {cleanJournalTag(tagDraft) && (
                <Button variant="secondary" onClick={addTag} className="px-1.5 text-caption">
                  {ru.journal.addTag}
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value || today())}
                aria-label={ru.journal.dateLabel}
                className="field bg-background"
              />
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value || currentTime())}
                aria-label={ru.journal.timeLabel}
                className="field bg-background"
              />
            </div>
          </div>
        )}
      </div>
    </Sheet>
  )
}

/** Чип на белой шторке: невыбранный — на сером фоне, иначе его не видно. */
function TemplateChip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className="touch inline-flex shrink-0 items-center text-caption font-semibold"
    >
      <span
        className={[
          'inline-flex h-[var(--stride-chip-height)] items-center rounded-full px-2 transition-colors duration-200',
          selected ? 'bg-accent text-on-accent' : 'bg-background text-label',
        ].join(' ')}
      >
        {children}
      </span>
    </button>
  )
}
