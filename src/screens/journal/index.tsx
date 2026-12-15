import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, RotateCcw, Search, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Chip, ConfirmSheet, Icon, IconButton, Screen } from '../../design/components'
import { addDays, currentHour, today } from '../../engine/dates'
import { daypartOf } from '../../engine/daypart'
import { filterJournal, groupJournalByDay, journalAverage, journalMoodTrend, journalStreak, journalTags } from '../../engine/journal'
import { useJournal, useJournalStore, type JournalDraft, type JournalEntry } from '../../state/journal'
import { useProfileStore } from '../../state/profile'
import { useUiStore } from '../../state/ui'
import { ChatButton } from '../shell/ChatButton'
import { ProfileButton } from '../shell/ProfileButton'
import { JournalComposer, type JournalComposerStart } from './JournalComposer'
import { JournalEntryCard } from './JournalEntryCard'
import { JournalQuickEntry } from './JournalQuickEntry'
import { JournalTrend } from './JournalTrend'
import { MoodPicker } from './MoodPicker'

/** Сколько текста записи уходит Наставнику в разбор. */
const DISCUSS_LENGTH = 900

/** Вкладка «Дневник»: записи о мыслях и днях, настроение за две недели и разбор записи с Наставником. */
export function JournalScreen() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const toast = useUiStore((s) => s.toast)
  const { entries, loading, failed } = useJournal()
  const load = useJournalStore((s) => s.load)
  const saveEntry = useJournalStore((s) => s.save)
  const removeEntry = useJournalStore((s) => s.remove)

  const [composer, setComposer] = useState<{ open: boolean; key: number; start: JournalComposerStart }>({ open: false, key: 0, start: {} })
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [query, setQuery] = useState<string | null>(null)
  const [tag, setTag] = useState<string | null>(null)
  const [removing, setRemoving] = useState<JournalEntry | null>(null)

  const date = today()
  const tags = useMemo(() => journalTags(entries), [entries])
  // Тег мог исчезнуть вместе с последней записью — тогда показываем все.
  const activeTag = tag !== null && tags.includes(tag) ? tag : null
  const searchOpen = query !== null && entries.length > 0
  const groups = useMemo(() => groupJournalByDay(filterJournal(entries, query ?? '', activeTag)), [entries, query, activeTag])
  const streak = useMemo(() => journalStreak(entries, date), [entries, date])
  const trend = useMemo(() => journalMoodTrend(entries, date), [entries, date])
  const averages = useMemo(() => ({
    mood: journalAverage(entries, 'mood', date),
    energy: journalAverage(entries, 'energy', date),
    stress: journalAverage(entries, 'stress', date),
  }), [entries, date])

  const overview = !searchOpen && activeTag === null
  const dayLabel = (day: string) =>
    day === date ? ru.journal.today : day === addDays(date, -1) ? ru.journal.yesterday : ru.journal.day(day, Number(date.slice(0, 4)))

  const openComposer = (start: JournalComposerStart = {}) => setComposer((prev) => ({ open: true, key: prev.key + 1, start }))
  const closeComposer = () => setComposer((prev) => ({ ...prev, open: false }))

  const newParam = searchParams.get('new')
  useEffect(() => {
    if (!newParam) return
    const start: JournalComposerStart =
      newParam === 'day' || newParam === 'evening'
        ? { template: 'day' }
        : newParam === 'thought' || newParam === 'thanks' || newParam === 'trigger'
          ? { template: newParam }
          : {}
    setComposer((prev) => ({ open: true, key: prev.key + 1, start }))
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [newParam, searchParams, setSearchParams])

  const save = async (draft: JournalDraft) => {
    const outcome = await saveEntry(draft)
    if (outcome === 'signed-out' || outcome === 'failed') {
      toast(outcome === 'signed-out' ? ru.journal.signedOut : ru.common.saveError)
      return false as const
    } else {
      if (!composer.start.entry && draft.date === date && draft.mood !== null) {
        const metrics = {
          ...(draft.energy !== null ? { energy: draft.energy } : {}),
          ...(draft.stress !== null ? { stress: draft.stress } : {}),
        }
        await useProfileStore
          .getState()
          .recordReflection(
            draft.mood,
            draft.body.trim() || null,
            Object.keys(metrics).length > 0 ? metrics : undefined,
          )
          .catch(() => undefined)
      }
      // Новая запись может не пройти текущий фильтр. При правке остаёмся в результатах.
      if (!composer.start.entry) {
        setQuery(null)
        setTag(null)
      }
      closeComposer()
      toast(outcome === 'synced' ? ru.journal.saved : ru.journal.savedUnsynced)
    }
  }

  const remove = async (entry: JournalEntry) => {
    const removed = (await removeEntry(entry.id)) === 'removed'
    if (removed && entries.length === 1) {
      setQuery(null)
      setTag(null)
    }
    toast(removed ? ru.journal.removed : ru.journal.removeError)
  }

  const discuss = (entry: JournalEntry) => {
    navigate('/chat', { state: { prompt: ru.journal.discussPrompt(entry.title, entry.date, entry.body.slice(0, DISCUSS_LENGTH)) } })
  }

  return (
    <Screen
      title={ru.screens.journal}
      subtitle={entries.length === 0 ? ru.journal.emptySubtitle : ru.journal.subtitle(entries.length, streak)}
      tabbed
      leading={<ProfileButton />}
      trailing={
        <div className="flex shrink-0 items-center">
          {entries.length > 0 && (
            <IconButton
              icon={searchOpen ? X : Search}
              tone={searchOpen ? 'muted' : 'accent'}
              label={searchOpen ? ru.common.close : ru.common.search}
              onClick={() => {
                setTemplatesOpen(false)
                setQuery(searchOpen ? null : '')
              }}
            />
          )}
          <ChatButton />
          <IconButton icon={Plus} iconSize={21} label={ru.journal.newEntry} onClick={() => openComposer()} />
        </div>
      }
    >
      <div className="flex flex-col gap-1.5">
        {overview && (
          <Card padding={1} className="flex flex-col gap-1">
            <h2 className="px-1 text-body font-semibold">{ru.journal.greeting[daypartOf(currentHour())]}</h2>
            <MoodPicker captions value={null} onPick={(mood) => openComposer({ mood })} />
          </Card>
        )}
        <JournalQuickEntry
          expanded={templatesOpen}
          onToggle={() => setTemplatesOpen((open) => !open)}
          onTemplate={(template) => openComposer({ template })}
        />
        {searchOpen && (
          <input
            type="search"
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
            placeholder={ru.journal.searchPlaceholder}
            aria-label={ru.common.search}
            className="field"
          />
        )}
        {tags.length > 0 && (
          <div className="no-scrollbar -mx-2 -my-1 flex gap-1 overflow-x-auto px-2 py-1">
            <Chip selected={activeTag === null} onClick={() => setTag(null)} className="text-caption font-semibold">
              {ru.journal.allTags}
            </Chip>
            {tags.map((item) => (
              <Chip key={item} selected={activeTag === item} onClick={() => setTag(activeTag === item ? null : item)} className="text-caption font-semibold">
                {ru.journal.tag(item)}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {failed && (
        <Card className="flex flex-col items-center gap-1 text-center">
          <p role="status" className="text-caption text-label-secondary">{ru.journal.loadError}</p>
          <Button size="small" variant="secondary" onClick={() => void load()}>
            <Icon icon={RotateCcw} size={17} />
            {ru.common.retry}
          </Button>
        </Card>
      )}

      {entries.length > 0 && groups.length === 0 && (
        <Card role="status" className="text-center text-label-secondary">{ru.journal.nothingFound}</Card>
      )}
      {entries.length === 0 && loading && (
        <Card role="status" className="text-center text-label-secondary">{ru.journal.loading}</Card>
      )}
      {entries.length === 0 && !loading && !failed && (
        <div className="flex flex-col gap-0.5 px-1 text-center">
          <h2 className="text-body font-semibold">{ru.journal.emptyTitle}</h2>
          <p className="text-caption text-label-secondary">{ru.journal.emptyText}</p>
        </div>
      )}

      {groups.length > 0 && (
        <div className="flex flex-col gap-2">
          {groups.map((group) => (
            <section key={group.date} className="flex flex-col gap-1">
              <h2 className="px-1 text-caption font-semibold uppercase text-label-secondary">{dayLabel(group.date)}</h2>
              {group.items.map((entry) => (
                <JournalEntryCard
                  key={entry.id}
                  entry={entry}
                  onTag={setTag}
                  onDiscuss={() => discuss(entry)}
                  onEdit={() => openComposer({ entry })}
                  onRemove={() => setRemoving(entry)}
                />
              ))}
            </section>
          ))}
        </div>
      )}

      {overview && averages.mood !== null && <JournalTrend days={trend} averages={averages} dayLabel={dayLabel} />}

      <JournalComposer key={composer.key} open={composer.open} start={composer.start} onClose={closeComposer} onSave={save} />
      <ConfirmSheet
        open={removing !== null}
        title={ru.journal.removeTitle}
        message={ru.journal.removeText}
        confirmLabel={ru.journal.remove}
        danger
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) void remove(removing)
        }}
      />
    </Screen>
  )
}
