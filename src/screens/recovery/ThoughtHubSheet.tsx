import { useState } from 'react'
import { CalendarDays, MessageCircle, NotebookPen, Plus, Trash2 } from 'lucide-react'
import type { ThoughtRecord } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Card, ConfirmSheet, EntityTile, Icon, Sheet } from '../../design/components'
import { isValidDate } from '../../engine/dates'
import { thoughtsForFilter } from '../../engine/recovery'

export interface ThoughtHubSheetProps {
  open: boolean
  onClose: () => void
  thoughts: readonly ThoughtRecord[]
  thoughtDates: readonly string[]
  onNewThought: () => void
  onDeleteThought: (id: string) => void
  onDiscussWithCoach: (thought: ThoughtRecord) => void
}

/**
 * Хаб «Дневник мыслей»: сверху плитка создания новой записи,
 * ниже «Мои записи» с выбором дня и кнопкой «Разобрать с Наставником».
 */
export function ThoughtHubSheet({
  open,
  onClose,
  thoughts,
  thoughtDates,
  onNewThought,
  onDeleteThought,
  onDiscussWithCoach,
}: ThoughtHubSheetProps) {
  const [selectedDate, setSelectedDate] = useState<string | 'all'>('all')
  const [deleteTarget, setDeleteTarget] = useState<ThoughtRecord | null>(null)

  const visibleThoughts = thoughtsForFilter(thoughts, selectedDate)
  const datePickerValue = selectedDate === 'all' ? (thoughtDates[0] ?? '') : selectedDate

  return (
    <>
      <Sheet open={open} onClose={onClose} label={ru.plan.recovery.thoughtsTitle}>
        <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-title font-bold">{ru.plan.recovery.thoughtsTitle}</h2>
            <p className="text-caption text-label-secondary">{ru.plan.recovery.thought.intro}</p>
          </div>

          <div className="grid grid-cols-2 gap-1">
            <EntityTile
              wide
              flipped={false}
              color="var(--color-accent)"
              label={`${ru.plan.recovery.thoughtHub.newTileTitle}. ${ru.plan.recovery.thoughtHub.newTileMeta}`}
              leading={
                <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
                  <Icon icon={NotebookPen} size={20} />
                </span>
              }
              title={ru.plan.recovery.thoughtHub.newTileTitle}
              meta={
                <span className="flex items-center gap-0.5 truncate text-accent">
                  <Icon icon={Plus} size={14} />
                  <span className="truncate">{ru.plan.recovery.thoughtHub.newTileMeta}</span>
                </span>
              }
              onPress={onNewThought}
            />
          </div>

          <section className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1 px-0.5">
              <h3 className="text-body font-semibold">{ru.plan.recovery.thoughtHub.myEntriesTitle}</h3>
              <label className="touch relative flex items-center gap-0.5 rounded-full bg-fill px-1.5 text-caption font-semibold text-accent">
                <Icon icon={CalendarDays} size={14} />
                <span>
                  {selectedDate === 'all'
                    ? ru.plan.recovery.thoughtHub.pickDate
                    : formatDate(selectedDate, Number(selectedDate.slice(0, 4)))}
                </span>
                <input
                  type="date"
                  value={datePickerValue}
                  aria-label={ru.plan.recovery.thoughtHub.pickDate}
                  onChange={(e) => {
                    if (isValidDate(e.target.value)) setSelectedDate(e.target.value)
                  }}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            </div>

            <div className="agenda-filter-scroll -mr-2 flex gap-1 overflow-x-auto pr-2">
              <button
                type="button"
                aria-pressed={selectedDate === 'all'}
                onClick={() => setSelectedDate('all')}
                className={[
                  'touch shrink-0 rounded-full border px-1.5 text-caption font-semibold',
                  selectedDate === 'all' ? 'border-accent bg-accent/10 text-accent' : 'border-separator bg-card text-label-secondary',
                ].join(' ')}
              >
                {ru.plan.recovery.thoughtHub.allDays}
              </button>
              {thoughtDates.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={selectedDate === d}
                  onClick={() => setSelectedDate(d)}
                  className={[
                    'touch shrink-0 rounded-full border px-1.5 text-caption font-semibold',
                    selectedDate === d ? 'border-accent bg-accent/10 text-accent' : 'border-separator bg-card text-label-secondary',
                  ].join(' ')}
                >
                  {formatDate(d, Number(d.slice(0, 4)))}
                </button>
              ))}
            </div>

            {visibleThoughts.length === 0 ? (
              <Card padding={2} className="bg-background">
                <p className="text-body text-label-secondary">
                  {selectedDate === 'all' ? ru.plan.recovery.thoughtHub.emptyAll : ru.plan.recovery.thoughtHub.emptyDay}
                </p>
              </Card>
            ) : (
              <Card padding={1} className="bg-background">
                <ul className="flex flex-col">
                  {visibleThoughts.map((thought, index) => (
                    <li
                      key={thought.id}
                      className={['flex flex-col gap-1 p-1.5', index > 0 ? 'row-separator' : ''].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-caption font-semibold text-label-secondary">
                          {formatDate(thought.date, Number(thought.date.slice(0, 4)))}
                        </span>
                        <button
                          type="button"
                          aria-label={ru.plan.recovery.thoughtHub.deleteAction}
                          onClick={() => setDeleteTarget(thought)}
                          className="touch flex size-[var(--stride-touch)] items-center justify-center rounded-full text-label-secondary"
                        >
                          <Icon icon={Trash2} size={16} />
                        </button>
                      </div>
                      <p className="break-words text-body font-semibold text-label">
                        {thought.automaticThought || thought.situation || ru.plan.recovery.tile.thoughtFallbackTitle}
                      </p>
                      {thought.emotions && (
                        <p className="break-words text-caption text-label-secondary">{thought.emotions}</p>
                      )}
                      {thought.balancedThought && (
                        <p className="break-words rounded-field bg-fill px-1.5 py-1 text-caption text-label">
                          {thought.balancedThought}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => onDiscussWithCoach(thought)}
                        className="touch flex items-center justify-center gap-1 self-start rounded-full bg-accent/12 px-2 text-caption font-semibold text-accent"
                      >
                        <Icon icon={MessageCircle} size={15} />
                        <span>{ru.plan.recovery.thoughtHub.discussWithCoach}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        </div>
      </Sheet>

      <ConfirmSheet
        open={deleteTarget !== null}
        title={ru.plan.recovery.thoughtHub.deleteConfirmTitle}
        message={ru.plan.recovery.thoughtHub.deleteConfirmHint}
        confirmLabel={ru.plan.recovery.thoughtHub.deleteAction}
        danger
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteThought(deleteTarget.id)
          setDeleteTarget(null)
        }}
      />
    </>
  )
}
