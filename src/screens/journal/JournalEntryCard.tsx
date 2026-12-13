import { useState } from 'react'
import { motion } from 'framer-motion'
import { MessageCircle, NotebookPen, Pencil, Trash2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { journalPreview } from '../../engine/journal'
import type { JournalEntry } from '../../state/journal'

const LONG_TEXT = 180

function CardAction({ icon, label, tone, onClick }: { icon: LucideIcon; label: string; tone: string; onClick: () => void }) {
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
      className={['touch flex shrink-0 items-center justify-center rounded-full bg-fill', tone].join(' ')}
    >
      <Icon icon={icon} size={16} />
    </motion.button>
  )
}

export function JournalEntryCard({ entry, onTag, onDiscuss, onEdit, onRemove }: {
  entry: JournalEntry
  onTag: (tag: string) => void
  onDiscuss: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const m = useMotion()
  const [expanded, setExpanded] = useState(false)
  const { heading, rest } = journalPreview(entry)
  const long = rest.length > LONG_TEXT
  const when = [entry.time, entry.syncedAt === null ? ru.journal.notInObsidian : ''].flatMap((part) => part || []).join(' · ')

  return (
    <Card className="flex flex-col gap-1.5">
      <div className="flex items-start gap-1.5">
        <span
          role={entry.mood ? 'img' : undefined}
          aria-label={entry.mood ? ru.journal.moodWords[entry.mood - 1] : undefined}
          className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/12 text-title leading-none text-accent"
        >
          {entry.mood ? ru.journal.moodFaces[entry.mood - 1] : <Icon icon={NotebookPen} size={18} />}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-caption tabular-nums text-label-secondary">{when}</span>
          <h3 className="break-words text-body font-semibold leading-snug">{heading}</h3>
        </div>
      </div>

      {rest && (
        <p className={['whitespace-pre-wrap break-words text-body leading-relaxed', long && !expanded ? 'line-clamp-3' : ''].join(' ')}>
          {rest}
        </p>
      )}
      {long && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="touch -my-1 self-start text-caption font-semibold text-accent"
        >
          {expanded ? ru.journal.collapse : ru.journal.readAll}
        </button>
      )}

      {(entry.energy || entry.stress || entry.tags.length > 0) && (
        <div className="-my-1 flex flex-wrap items-center gap-x-1">
          {entry.energy && (
            <span className="rounded-full bg-ring-green/15 px-1 py-0.5 text-caption font-medium text-ring-green-label">
              {ru.journal.score(ru.journal.energy, entry.energy)}
            </span>
          )}
          {entry.stress && (
            <span className="rounded-full bg-warning/15 px-1 py-0.5 text-caption font-medium text-warning">
              {ru.journal.score(ru.journal.stress, entry.stress)}
            </span>
          )}
          {entry.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                haptic()
                onTag(tag)
              }}
              className="touch inline-flex max-w-full items-center justify-center text-caption text-label-secondary"
            >
              <span className="truncate rounded-full bg-fill px-1 py-0.5">{ru.journal.tag(tag)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1">
        <motion.button
          type="button"
          whileTap={m.press.whileTap}
          transition={m.spring}
          onClick={() => {
            haptic()
            onDiscuss()
          }}
          className="touch inline-flex min-w-0 flex-1 items-center justify-center gap-0.5 rounded-full bg-accent/12 px-1.5 text-caption font-semibold text-accent"
        >
          <Icon icon={MessageCircle} size={14} />
          {ru.journal.discuss}
        </motion.button>
        <CardAction icon={Pencil} label={ru.journal.edit} tone="text-label-secondary" onClick={onEdit} />
        <CardAction icon={Trash2} label={ru.journal.remove} tone="text-danger" onClick={onRemove} />
      </div>
    </Card>
  )
}
