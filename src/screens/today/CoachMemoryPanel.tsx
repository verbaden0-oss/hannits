import { motion } from 'framer-motion'
import { Trash2 } from 'lucide-react'
import type { CoachMemoryCategory } from '../../engine/coach'
import type { CoachMemoryItem } from '../../engine/coach/chatContext'
import { Button, Card, Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { ru } from '../../content/ru'

const MANUAL_MEMORY_CATS: readonly CoachMemoryCategory[] = [
  'like',
  'dislike',
  'character',
  'schedule',
  'trigger',
  'tactic',
]

export interface CoachMemoryPanelProps {
  variant: 'page' | 'sheet'
  memoryNotes: ReadonlyArray<CoachMemoryItem>
  newMemoryDraft: string
  manualCategory: CoachMemoryCategory
  onDraftChange: (value: string) => void
  onCategoryChange: (category: CoachMemoryCategory) => void
  onAdd: () => void
  onRemove: (noteId: string) => void
  onClear: () => void
}

export function CoachMemoryPanel({
  variant,
  memoryNotes,
  newMemoryDraft,
  manualCategory,
  onDraftChange,
  onCategoryChange,
  onAdd,
  onRemove,
  onClear,
}: CoachMemoryPanelProps) {
  const m = useMotion()
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between gap-1.5">
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto py-0.5">
        {variant === 'page' && (
          <div className="px-0.5">
            <h2 className="text-title font-bold">{ru.coachAi.chat.memoryTitle}</h2>
            <p className="text-caption text-label-secondary">{ru.coachAi.chat.memoryHint}</p>
          </div>
        )}
        {memoryNotes.length === 0 ? (
          <Card padding={2}>
            <p className="text-body text-label-secondary">{ru.coachAi.chat.memoryEmpty}</p>
          </Card>
        ) : (
          <Card padding={1} className="flex flex-col">
            {memoryNotes.map((note, idx) => (
              <div
                key={note.id}
                className={[
                  'flex items-start justify-between gap-1 p-1',
                  idx > 0 ? 'row-separator' : '',
                ].join(' ')}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1 text-caption font-semibold text-label-secondary">
                    <span>{ru.coachAi.chat.memoryCategories[note.category]}</span>
                    {note.source === 'auto' && <span>· {ru.coachAi.chat.memoryAutoBadge}</span>}
                    {note.evidenceCount && note.evidenceCount > 1 && (
                      <span className="rounded-full bg-accent/15 px-1 text-accent">
                        {ru.coachAi.chat.memoryEvidence(note.evidenceCount)}
                      </span>
                    )}
                    {note.contradictsId && (
                      <span className="rounded-full bg-warning/15 px-1 text-warning">
                        {ru.coachAi.chat.memoryContradictionBadge}
                      </span>
                    )}
                  </div>
                  <span className="text-body leading-snug text-label">{note.text}</span>
                  {note.reasoning && (
                    <span className="text-caption leading-snug text-label-secondary">{note.reasoning}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(note.id)}
                  aria-label={ru.coachAi.chat.removeNote}
                  className="touch flex shrink-0 items-center justify-center text-label-secondary"
                >
                  <Icon icon={Trash2} size={16} />
                </button>
              </div>
            ))}
          </Card>
        )}
      </div>
      <div className="mt-auto flex shrink-0 flex-col gap-1 border-t border-separator/40 pt-1">
        <div className="flex flex-wrap gap-1" role="group" aria-label={ru.coachAi.chat.memoryCategoryLabel}>
          {MANUAL_MEMORY_CATS.map((cat) => {
            const activeCat = manualCategory === cat
            return (
              <motion.button
                key={cat}
                type="button"
                aria-pressed={activeCat}
                whileTap={m.press.whileTap}
                transition={m.spring}
                onClick={() => {
                  haptic()
                  onCategoryChange(cat)
                }}
                className={[
                  'touch rounded-full px-1.5 text-caption font-semibold transition-colors',
                  activeCat
                    ? 'bg-accent text-on-accent'
                    : 'border border-separator bg-card text-label-secondary',
                ].join(' ')}
              >
                {ru.coachAi.chat.memoryCategories[cat]}
              </motion.button>
            )
          })}
        </div>
        <form
          className="surface flex items-center gap-1 rounded-card p-1"
          onSubmit={(e) => {
            e.preventDefault()
            onAdd()
          }}
        >
          <input
            style={{ fontSize: '16px' }}
            className="min-h-[var(--stride-touch)] flex-1 bg-transparent px-1 outline-none"
            maxLength={140}
            value={newMemoryDraft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder={ru.coachAi.chat.memoryPlaceholder}
            aria-label={ru.coachAi.chat.memoryPlaceholder}
          />
          <Button type="submit" disabled={newMemoryDraft.trim().length < 3}>
            {ru.coachAi.chat.memoryAdd}
          </Button>
        </form>
        {memoryNotes.length > 0 && (
          <Button variant="ghost" onClick={onClear}>
            {ru.coachAi.chat.memoryClear}
          </Button>
        )}
      </div>
    </div>
  )
}
