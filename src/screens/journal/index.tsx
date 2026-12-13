import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Flame, Plus, RotateCcw, Search, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Chip, ConfirmSheet, EntityTile, HabitIcon, Icon, Screen, habitColor } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { addDays, currentHour, today } from '../../engine/dates'
import { daypartOf } from '../../engine/daypart'
import { filterJournal, groupJournalByDay, journalAverage, journalMoodTrend, journalStreak, journalTags } from '../../engine/journal'
import { useJournal, useJournalStore, type JournalDraft, type JournalEntry } from '../../state/journal'
import { useUiStore } from '../../state/ui'
import { ChatButton } from '../shell/ChatButton'
import { ProfileButton } from '../shell/ProfileButton'
import { JournalComposer, type JournalComposerStart } from './JournalComposer'
import { JournalEntryCard } from './JournalEntryCard'
import { JournalTrend } from './JournalTrend'
import { MoodPicker } from './MoodPicker'
import { JOURNAL_TEMPLATES } from './templates'

/** Сколько текста записи уходит Наставнику в разбор. */
const DISCUSS_LENGTH = 900

function HeaderButton({ icon, size, label, onClick }: { icon: LucideIcon; size: number; label: string; onClick: () => void }) {
  const m = useMotion()
  return (
    <motion.button
      type="button"
      whileTap={m.pressIcon.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        onClick()
      }}
      aria-label={label}
      className="touch flex items-center justify-center text-accent"
    >
      <Icon icon={icon} size={size} />
    </motion.button>
  )
}

/** Вкладка «Дневник»: записи о мыслях и днях, настроение за две недели и разбор записи с Наставником. */
export function JournalScreen() {
  const navigate = useNavigate()
  const toast = useUiStore((s) => s.toast)
  const { entries, loading, failed } = useJournal()
  const load = useJournalStore((s) => s.load)
  const saveEntry = useJournalStore((s) => s.save)
  const removeEntry = useJournalStore((s) => s.remove)

  const [composer, setComposer] = useState<{ open: boolean; key: number; start: JournalComposerStart }>({ open: false, key: 0, start: {} })
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [removing, setRemoving] = useState<JournalEntry | null>(null)

  const date = today()
  const tags = useMemo(() => journalTags(entries), [entries])
  // Тег мог исчезнуть вместе с последней записью — тогда показываем все.
  const activeTag = tag !== null && tags.includes(tag) ? tag : null
  const groups = useMemo(() => groupJournalByDay(filterJournal(entries, query, activeTag)), [entries, query, activeTag])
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

  const save = async (draft: JournalDraft) => {
    const outcome = await saveEntry(draft)
    if (outcome === 'signed-out') toast(ru.journal.signedOut)
    else if (outcome === 'failed') toast(ru.common.saveError)
    else {
      closeComposer()
      toast(outcome === 'synced' ? ru.journal.saved : ru.journal.savedUnsynced)
    }
  }

  const remove = async (entry: JournalEntry) => {
    toast((await removeEntry(entry.id)) === 'removed' ? ru.journal.removed : ru.journal.removeError)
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
            <HeaderButton
              icon={searchOpen ? X : Search}
              size={20}
              label={searchOpen ? ru.common.close : ru.common.search}
              onClick={() => {
                setSearchOpen(!searchOpen)
                setQuery('')
              }}
            />
          )}
          <ChatButton />
          <HeaderButton icon={Plus} size={24} label={ru.journal.newEntry} onClick={() => openComposer()} />
        </div>
      }
    >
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

      {overview && (
        <>
          <Card className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-1">
              <h2 className="text-body font-semibold">{ru.journal.greeting[daypartOf(currentHour())]}</h2>
              {streak > 0 && (
                <span
                  role="img"
                  aria-label={ru.journal.streakAria(streak)}
                  className="inline-flex shrink-0 items-center gap-0.5 text-caption font-semibold text-warning"
                >
                  <Icon icon={Flame} size={14} />
                  {ru.journal.streak(streak)}
                </span>
              )}
            </div>
            <MoodPicker captions value={null} onPick={(mood) => openComposer({ mood })} />
          </Card>

          <div className="grid grid-cols-2 gap-1">
            {JOURNAL_TEMPLATES.map(({ key, icon, color }) => {
              const { title, meta } = ru.journal.templates[key]
              return (
                <EntityTile
                  key={key}
                  size="compact"
                  flipped={false}
                  color={habitColor(color)}
                  label={`${title}. ${meta}`}
                  leading={<HabitIcon name={icon} color={color} size={36} />}
                  title={title}
                  meta={<span className="truncate">{meta}</span>}
                  onPress={() => openComposer({ template: key })}
                />
              )
            })}
          </div>

          {averages.mood !== null && <JournalTrend days={trend} averages={averages} dayLabel={dayLabel} />}
        </>
      )}

      {tags.length > 0 && (
        <div className="no-scrollbar -mx-2 flex gap-1 overflow-x-auto px-2">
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

      {failed && (
        <Card className="flex flex-col items-center gap-1 text-center">
          <p role="status" className="text-caption text-label-secondary">{ru.journal.loadError}</p>
          <Button variant="ghost" onClick={() => void load()}>
            <Icon icon={RotateCcw} size={17} />
            {ru.common.retry}
          </Button>
        </Card>
      )}

      {entries.length > 0 && groups.length === 0 && (
        <Card className="text-center text-label-secondary">{ru.journal.nothingFound}</Card>
      )}
      {entries.length === 0 && loading && (
        <Card className="text-center text-label-secondary">{ru.journal.loading}</Card>
      )}
      {entries.length === 0 && !loading && !failed && (
        <Card padding={3} className="flex flex-col items-center gap-1.5 text-center">
          <HabitIcon name="notebook-pen" color="blue" size={48} />
          <strong className="text-body">{ru.journal.emptyTitle}</strong>
          <p className="text-caption text-label-secondary">{ru.journal.emptyText}</p>
          <Button onClick={() => openComposer()}>
            <Icon icon={Plus} size={17} />
            {ru.journal.emptyAction}
          </Button>
        </Card>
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
