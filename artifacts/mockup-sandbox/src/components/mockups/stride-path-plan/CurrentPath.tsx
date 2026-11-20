import './_current.css'
import { useState } from 'react'
import { Archive, ChevronRight, Flame, Layers, Pencil, Play, Snowflake, Timer } from 'lucide-react'
import { pathHabits, pathSkills } from './_current/fixtures'
import { ru } from './_current/ru'
import {
  AddButton, Card, CurrentShell, EntityTile, HabitIcon, HistoryDots, Icon, Ring, SectionTitle, useFlipSet,
} from './_current/primitives'

/**
 * «Путь» — реальные JSX-структуры экранной сетки и EntityTile,
 * с локальными fixture-данными вместо хранилищ приложения.
 */
export function CurrentPath() {
  const [flipped, flip] = useFlipSet()
  const [showHint, setShowHint] = useState(true)

  return (
    <CurrentShell title={ru.screens.path} active="path">
      <section className="flex flex-col">
        <SectionTitle trailing={<AddButton label={ru.path.addHabit} onClick={() => undefined} />}>
          {ru.path.habits}
        </SectionTitle>
        {showHint && pathHabits.length > 0 && (
          <Card padding={1} className="mt-3 flex items-center gap-1">
            <p className="flex-1 text-caption text-label-secondary">{ru.path.hint}</p>
            <button type="button" className="touch shrink-0 text-accent" onClick={() => setShowHint(false)}>
              {ru.path.hintClose}
            </button>
          </Card>
        )}
        <div className="mt-3 grid grid-cols-2 gap-1">
          {pathHabits.map((habit) => {
            const color = `var(--stride-color-habit-${habit.color})`
            const levelText = habit.progression[habit.level] ?? habit.progression[0]
            return (
              <div key={habit.id} className="list-none">
                <EntityTile
                  flipped={flipped.has(habit.id)}
                  color={color}
                  label={`${habit.title}. ${ru.path.flipHint}`}
                  onPress={() => flip(habit.id)}
                  muted={habit.paused}
                  leading={
                    <>
                      <HabitIcon name={habit.icon} color={habit.color} />
                      {habit.paused && <Icon icon={Snowflake} size={16} className="ml-1 mt-0.5 text-ring-blue-label" />}
                    </>
                  }
                  title={habit.title}
                  meta={
                    <>
                      <span className="truncate">{levelText}</span>
                      {habit.current > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-warning">
                          <Icon icon={Flame} size={13} />
                          {habit.current}
                        </span>
                      )}
                    </>
                  }
                  back={
                    <>
                      <span className="flex items-center gap-0.5 text-title font-bold text-warning">
                        <Icon icon={Flame} size={20} />
                        {habit.current}
                      </span>
                      <HistoryDots marks={habit.history} color={color} />
                      <span className="mt-auto truncate text-caption font-semibold">{ru.path.streak(habit.current, habit.best)}</span>
                      <span className="truncate text-caption text-label-secondary">{ru.path.level(habit.level + 1, habit.progression.length)}</span>
                      {habit.freezeAvailable && (
                        <span className="flex items-center gap-0.5 text-caption text-ring-blue-label">
                          <Icon icon={Snowflake} size={13} className="shrink-0" />
                          <span className="truncate">{ru.path.freezeAvailable}</span>
                        </span>
                      )}
                    </>
                  }
                  menu={{
                    label: ru.today.tileMore(habit.title),
                    items: [
                      { id: 'edit', icon: Pencil, label: ru.path.actionEdit, onSelect: () => undefined },
                      { id: 'archive', icon: Archive, label: ru.today.actionArchive, danger: true, dividerBefore: true, onSelect: () => undefined },
                    ],
                  }}
                />
              </div>
            )
          })}
        </div>
      </section>

      <section className="flex flex-col">
        <SectionTitle trailing={<AddButton label={ru.skills.add} onClick={() => undefined} />}>{ru.path.skills}</SectionTitle>
        <div className="mt-3 grid grid-cols-2 gap-1">
          {pathSkills.map((row) => (
            <EntityTile
              key={row.id}
              wide={pathSkills.length === 1}
              flipped={flipped.has(`skill:${row.id}`)}
              color="var(--color-ring-green)"
              label={`${row.title}. ${ru.path.flipHint}`}
              onPress={() => flip(`skill:${row.id}`)}
              leading={<Ring value={{ ratio: row.ratio, hasPlan: true, color: 'var(--color-ring-green)' }} size="var(--stride-list-icon)" stroke={18} />}
              title={row.title}
              meta={
                <>
                  <span className="truncate">{row.stage ? ru.stages[row.stage.key as keyof typeof ru.stages] : ru.skills.finished}</span>
                  {row.due > 0 && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-accent">
                      <Icon icon={Layers} size={13} />
                      {row.due}
                    </span>
                  )}
                </>
              }
              back={
                <>
                  <span className="flex items-center gap-0.5 text-title font-bold text-ring-green-label">
                    <Icon icon={Timer} size={22} />
                    {row.xp}
                  </span>
                  <span className="mt-auto text-caption font-semibold">{ru.path.skillMinutes(row.xp)}</span>
                  <span className="truncate text-caption text-label-secondary">
                    {row.stage ? ru.path.skillSessions(row.done, row.stage.targetSessions) : ru.skills.finished}
                  </span>
                  {row.due > 0 && <span className="truncate text-caption text-accent">{ru.skills.dueCards(row.due)}</span>}
                </>
              }
              menu={{
                label: ru.today.tileMore(row.title),
                items: [
                  { id: 'start', icon: Play, label: ru.path.actionStart, onSelect: () => undefined },
                  { id: 'open', icon: ChevronRight, label: ru.path.actionOpen, onSelect: () => undefined },
                ],
              }}
            />
          ))}
        </div>
      </section>
    </CurrentShell>
  )
}
