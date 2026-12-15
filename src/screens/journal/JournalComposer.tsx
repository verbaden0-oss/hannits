import { useEffect, useRef, useState } from 'react'
import { Save } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Chip, Disclosure, Icon, Sheet, moodColor } from '../../design/components'
import { currentTime, today } from '../../engine/dates'
import { MAX_JOURNAL_TAG_LENGTH, addJournalTag, cleanJournalTag, toggleJournalTag } from '../../engine/journal'
import { clearJournalDraft, readJournalDraft, writeJournalDraft } from '../../state/drafts'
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

interface InitialJournalState {
  date: string
  time: string
  title: string
  body: string
  mood: JournalScore | null
  energy: JournalScore | null
  stress: JournalScore | null
  tags: string[]
  tagDraft: string
  template: JournalTemplateKey | null
  detailsOpen: boolean
  restored: boolean
}

function buildFreshJournalState(start: JournalComposerStart): InitialJournalState {
  const { entry } = start
  const initialTemplate = start.template ? ru.journal.templates[start.template] : null
  const tags = entry?.tags ?? (initialTemplate ? [initialTemplate.tag] : [])
  return {
    date: entry?.date || today(),
    time: entry?.time || currentTime(),
    title: entry?.title ?? '',
    body: entry?.body ?? initialTemplate?.prefill ?? '',
    mood: entry?.mood ?? start.mood ?? null,
    energy: entry?.energy ?? null,
    stress: entry?.stress ?? null,
    tags,
    tagDraft: '',
    template: start.template ?? null,
    detailsOpen: Boolean(entry && (entry.energy || entry.stress || entry.tags.length > 0)),
    restored: false,
  }
}

function buildInitialJournalState(start: JournalComposerStart, open: boolean): InitialJournalState {
  if (!open || start.entry) return buildFreshJournalState(start)
  const saved = readJournalDraft()
  if (!saved) return buildFreshJournalState(start)
  const hasCustomTags = saved.tags.some((t) => !isTemplateTag(t))
  return {
    date: saved.date,
    time: saved.time || currentTime(),
    title: saved.title,
    body: saved.body,
    mood: start.mood ?? saved.mood,
    energy: saved.energy,
    stress: saved.stress,
    tags: saved.tags,
    tagDraft: saved.tagDraft,
    template: saved.template,
    detailsOpen: Boolean(saved.energy || saved.stress || hasCustomTags || saved.tagDraft),
    restored: true,
  }
}

/** Форма записи. Несохранённый черновик новой записи переживает случайное закрытие шторки. */
export function JournalComposer({ open, start, onClose, onSave }: {
  open: boolean
  start: JournalComposerStart
  onClose: () => void
  onSave: (draft: JournalDraft) => Promise<void | false>
}) {
  const { entry } = start
  const [initial] = useState(() => buildInitialJournalState(start, open))
  // Номер записи — с самого начала: повтор после обрыва связи обновит её, а не создаст вторую.
  const [id] = useState(() => entry?.id ?? crypto.randomUUID())
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(initial.time)
  const [title, setTitle] = useState(initial.title)
  const [body, setBody] = useState<string>(initial.body)
  const [mood, setMood] = useState<JournalScore | null>(initial.mood)
  const [energy, setEnergy] = useState<JournalScore | null>(initial.energy)
  const [stress, setStress] = useState<JournalScore | null>(initial.stress)
  const [tags, setTags] = useState<string[]>(initial.tags)
  const [tagDraft, setTagDraft] = useState(initial.tagDraft)
  const [template, setTemplate] = useState<JournalTemplateKey | null>(initial.template)
  const [detailsOpen, setDetailsOpen] = useState(initial.detailsOpen)
  const [restoredDraft, setRestoredDraft] = useState(initial.restored)
  const [saving, setSaving] = useState(false)
  const wasOpenRef = useRef(open)
  const hydratingRef = useRef(false)
  const savedRef = useRef(false)

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false
      return
    }
    if (wasOpenRef.current) return
    wasOpenRef.current = true
    savedRef.current = false
    hydratingRef.current = true
    const next = buildInitialJournalState(start, true)
    setDate(next.date)
    setTime(next.time)
    setTitle(next.title)
    setBody(next.body)
    setMood(next.mood)
    setEnergy(next.energy)
    setStress(next.stress)
    setTags(next.tags)
    setTagDraft(next.tagDraft)
    setTemplate(next.template)
    setDetailsOpen(next.detailsOpen)
    setRestoredDraft(next.restored)
  }, [open, start])

  useEffect(() => {
    if (!open || entry) return
    if (hydratingRef.current) {
      hydratingRef.current = false
      return
    }
    if (savedRef.current) return
    writeJournalDraft({ date, time, title, body, mood, energy, stress, tags, tagDraft, template })
  }, [open, entry, date, time, title, body, mood, energy, stress, tags, tagDraft, template])

  const heading = entry ? ru.journal.editEntry : template ? ru.journal.templates[template].title : ru.journal.newEntry
  const shownTags = [...new Set<string>([...ru.journal.presetTags, ...tags])]

  const discardDraft = () => {
    clearJournalDraft()
    const fresh = buildFreshJournalState(start)
    setDate(fresh.date)
    setTime(fresh.time)
    setTitle(fresh.title)
    setBody(fresh.body)
    setMood(fresh.mood)
    setEnergy(fresh.energy)
    setStress(fresh.stress)
    setTags(fresh.tags)
    setTagDraft(fresh.tagDraft)
    setTemplate(fresh.template)
    setDetailsOpen(fresh.detailsOpen)
    setRestoredDraft(false)
  }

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
      const result = await onSave({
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
      if (!entry && result !== false) {
        savedRef.current = true
        clearJournalDraft()
      }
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
        <div className="flex flex-wrap items-center justify-between gap-1">
          <h2 className="text-title font-bold">{heading}</h2>
          {!entry && restoredDraft && (
            <Button size="small" variant="ghost" onClick={discardDraft}>
              {ru.journal.discardDraft}
            </Button>
          )}
        </div>

        {!entry && (
          <div className="no-scrollbar -mx-2 -my-1 flex shrink-0 gap-1 overflow-x-auto px-2 py-1">
            {JOURNAL_TEMPLATES.map(({ key }) => (
              <Chip key={key} selected={template === key} onClick={() => pickTemplate(key)} className="text-caption font-semibold">
                {ru.journal.templates[key].title}
              </Chip>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-1 text-caption font-semibold">
            <span className="text-label-secondary">{ru.journal.moodTitle}</span>
            {mood && (
              <span aria-hidden="true" style={{ color: moodColor(mood) }}>
                {ru.journal.moodWords[mood - 1]}
              </span>
            )}
          </div>
          <MoodPicker value={mood} onPick={(score) => setMood(mood === score ? null : score)} />
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={ru.journal.titlePlaceholder}
          aria-label={ru.journal.titleLabel}
          maxLength={TITLE_LENGTH}
          className="field font-semibold"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={template ? ru.journal.templates[template].hint : ru.journal.bodyPlaceholder}
          aria-label={ru.journal.bodyLabel}
          rows={7}
          maxLength={BODY_LENGTH}
          autoFocus
          className="field shrink-0 resize-y bg-inset leading-relaxed"
        />

        <Disclosure open={detailsOpen} onToggle={() => setDetailsOpen(!detailsOpen)} label={ru.journal.details} />

        {detailsOpen && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col rounded-card bg-inset px-1.5 py-0.5">
              <ScoreRow label={ru.journal.energy} value={energy} onSelect={setEnergy} />
              <ScoreRow label={ru.journal.stress} value={stress} onSelect={setStress} />
            </div>
            <div className="flex flex-wrap gap-x-1 rounded-card bg-inset px-1.5 py-0.5">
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
                className="field min-w-0 flex-1 bg-inset"
              />
              {cleanJournalTag(tagDraft) && (
                <Button size="small" variant="secondary" onClick={addTag}>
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
                className="field"
              />
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value || currentTime())}
                aria-label={ru.journal.timeLabel}
                className="field"
              />
            </div>
          </div>
        )}
      </div>
    </Sheet>
  )
}
