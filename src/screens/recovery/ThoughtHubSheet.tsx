import { useState } from 'react'
import { CalendarDays, MessageCircle, NotebookPen, Plus, Trash2 } from 'lucide-react'
import type { ThoughtRecord } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, Chip, ConfirmSheet, EntityTile, Icon, IconButton, Sheet } from '../../design/components'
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
              {/* Вид кнопки Button small; сама кнопка не подходит — внутри системный выбор даты */}
              <label className="touch control-soft relative flex items-center gap-1 rounded-full bg-accent-soft px-2 text-caption font-semibold text-accent">
                <Icon icon={CalendarDays} size={16} />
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
              <Chip className="text-caption" selected={selectedDate === 'all'} onClick={() => setSelectedDate('all')}>
                {ru.plan.recovery.thoughtHub.allDays}
              </Chip>
              {thoughtDates.map((d) => (
                <Chip key={d} className="text-caption" selected={selectedDate === d} onClick={() => setSelectedDate(d)}>
                  {formatDate(d, Number(d.slice(0, 4)))}
                </Chip>
              ))}
            </div>

            {visibleThoughts.length === 0 ? (
              <Card padding={2} className="bg-inset">
                <p className="text-body text-label-secondary">
                  {selectedDate === 'all' ? ru.plan.recovery.thoughtHub.emptyAll : ru.plan.recovery.thoughtHub.emptyDay}
                </p>
              </Card>
            ) : (
              <Card padding={1} className="bg-inset">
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
                        <IconButton
                          icon={Trash2}
                          iconSize={16}
                          tone="muted"
                          label={ru.plan.recovery.thoughtHub.deleteAction}
                          onClick={() => setDeleteTarget(thought)}
                        />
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
                      <Button
                        variant="secondary"
                        size="small"
                        className="max-w-full self-start"
                        onClick={() => onDiscussWithCoach(thought)}
                      >
                        <Icon icon={MessageCircle} size={16} />
                        {ru.plan.recovery.thoughtHub.discussWithCoach}
                      </Button>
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
