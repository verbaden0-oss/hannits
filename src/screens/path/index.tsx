import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, Reorder, motion } from 'framer-motion'
import { Archive, ArchiveRestore, ChevronRight, Ellipsis, Flame, Layers, Pencil, Plus, Snowflake, Timer, Trash2 } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, FlipTile, HabitIcon, Icon, Ring, Screen, SectionTitle, Sheet, habitColor, useFlipSet } from '../../design/components'
import { useMotion } from '../../design/motion'
import { usePath } from '../../state/path'
import { useSkillList } from '../../state/skillViews'
import { useHabitStore } from '../../state/habits'
import { useUiStore } from '../../state/ui'
import { readRaw, writeRaw } from '../../state/local'
import { HabitEditSheet } from '../today/HabitEditSheet'

const HINT_KEY = 'stride:path-hint'
const ARCHIVE_KEY = 'stride:path-archive-open'

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="touch flex items-center justify-center text-accent">
      <Icon icon={Plus} size={24} />
    </button>
  )
}

/**
 * «Путь» — всё, что я развиваю: привычки и навыки плитками, архив внизу.
 * Плитка привычки переворачивается: на обороте серия, рекорд и уровень.
 */
export function PathScreen() {
  const navigate = useNavigate()
  const m = useMotion()
  const { habits, archived } = usePath()
  const skills = useSkillList()
  const archive = useHabitStore((s) => s.archive)
  const restore = useHabitStore((s) => s.restore)
  const removeForever = useHabitStore((s) => s.removeForever)
  const reorderHabits = useHabitStore((s) => s.reorder)

  const onReorder = (ids: string[]) => {
    // Игнорируем «перестановку» в тот же порядок (защита от лишнего onReorder при перерисовке).
    const current = habits.map((h) => h.habit.id)
    if (ids.length === current.length && ids.every((id, i) => id === current[i])) return
    void reorderHabits(ids)
  }
  const toast = useUiStore((s) => s.toast)

  const [flipped, flip] = useFlipSet()
  const [actionsId, setActionsId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const [showArchive, setShowArchive] = useState(() => readRaw(ARCHIVE_KEY) === '1')
  const [showHint, setShowHint] = useState(() => readRaw(HINT_KEY) !== '1')

  const toggleArchive = () => {
    const next = !showArchive
    setShowArchive(next)
    writeRaw(ARCHIVE_KEY, next ? '1' : null)
  }
  const dismissHint = () => {
    writeRaw(HINT_KEY, '1')
    setShowHint(false)
  }

  const actionsFor = habits.find((h) => h.habit.id === actionsId)?.habit ?? null
  const run = (fn: () => Promise<void>, done: string) => void fn().then(() => toast(done)).catch(() => toast(ru.common.saveError))

  return (
    <Screen title={ru.screens.path} tabbed>
      <section className="flex flex-col">
        <SectionTitle trailing={<AddButton label={ru.path.addHabit} onClick={() => navigate('/habit/new', { state: { source: 'catalog' } })} />}>
          {ru.path.habits}
        </SectionTitle>
        {showHint && habits.length > 0 && (
          <Card padding={1} className="mt-3 flex items-center gap-1">
            <p className="flex-1 text-caption text-label-secondary">{ru.path.hint}</p>
            <Button variant="ghost" className="shrink-0" onClick={dismissHint}>
              {ru.path.hintClose}
            </Button>
          </Card>
        )}
        {habits.length === 0 ? (
          <Card padding={2} className="mt-3 flex flex-col items-start gap-1">
            <p className="text-body text-label-secondary">{ru.path.habitsEmptyHint}</p>
            <Button onClick={() => navigate('/habit/new', { state: { source: 'catalog' } })}>{ru.path.habitsEmptyAction}</Button>
          </Card>
        ) : (
          <Reorder.Group
            axis="y"
            values={habits.map((h) => h.habit.id)}
            onReorder={onReorder}
            className="mt-3 grid grid-cols-2 gap-1"
          >
            {habits.map(({ habit, current, best, level, levels, levelText, paused, freezeAvailable }) => (
              <Reorder.Item key={habit.id} value={habit.id} className="list-none">
                <FlipTile
                  key={habit.id}
                  flipped={flipped.has(habit.id)}
                  color={habitColor(habit.color)}
                  label={`${habit.title}. ${ru.path.flipHint}`}
                  onPress={() => flip(habit.id)}
                  muted={paused}
                  front={
                    <>
                      <div className="flex items-start">
                        <HabitIcon name={habit.icon} color={habit.color} />
                        {paused && <Icon icon={Snowflake} size={16} className="ml-1 mt-0.5 text-ring-blue-label" />}
                      </div>
                      <span className="mt-auto line-clamp-2 text-body font-semibold">{habit.title}</span>
                      <span className="flex items-center gap-1 text-caption text-label-secondary">
                        <span className="truncate">{levelText}</span>
                        {current > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-warning">
                            <Icon icon={Flame} size={13} />
                            {current}
                          </span>
                        )}
                      </span>
                    </>
                  }
                  back={
                    <>
                      <span className="flex items-center gap-0.5 text-title font-bold text-warning">
                        <Icon icon={Flame} size={22} />
                        {current}
                      </span>
                      <span className="mt-auto text-caption font-semibold">{ru.path.streak(current, best)}</span>
                      <span className="truncate text-caption text-label-secondary">{ru.path.level(level, levels)}</span>
                      {freezeAvailable && (
                        <span className="flex items-center gap-0.5 text-caption text-ring-blue-label">
                          <Icon icon={Snowflake} size={13} />
                          {ru.path.freezeAvailable}
                        </span>
                      )}
                    </>
                  }
                  corner={
                    <button
                      type="button"
                      onClick={() => setActionsId(habit.id)}
                      aria-haspopup="dialog"
                      aria-label={ru.today.tileMore(habit.title)}
                      className="touch flex items-center justify-center text-label-secondary"
                    >
                      <Icon icon={Ellipsis} size={22} />
                    </button>
                  }
                />
              </Reorder.Item>
            ))}
          </Reorder.Group>
        )}
      </section>

      <section className="flex flex-col">
        <SectionTitle trailing={<AddButton label={ru.skills.add} onClick={() => navigate('/skill/new')} />}>{ru.path.skills}</SectionTitle>
        {skills.length === 0 ? (
          <Card padding={2} className="mt-3 flex flex-col items-start gap-1">
            <p className="text-body text-label-secondary">{ru.skills.emptyHint}</p>
            <Button onClick={() => navigate('/skill/new')}>{ru.skills.emptyAction}</Button>
          </Card>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-1">
            {skills.map(({ skill, stage, ratio, due, done, xp }) => (
              <FlipTile
                key={skill.id}
                flipped={flipped.has(`skill:${skill.id}`)}
                color="var(--color-ring-green)"
                label={`${skill.title}. ${ru.path.flipHint}`}
                onPress={() => flip(`skill:${skill.id}`)}
                corner={
                  <button
                    type="button"
                    onClick={() => navigate(`/skill/${skill.id}`)}
                    aria-label={ru.path.openSkill(skill.title)}
                    className="touch flex items-center justify-center text-label-secondary"
                  >
                    <Icon icon={ChevronRight} size={22} />
                  </button>
                }
                back={
                  <>
                    <span className="flex items-center gap-0.5 text-title font-bold text-ring-green-label">
                      <Icon icon={Timer} size={22} />
                      {xp}
                    </span>
                    <span className="mt-auto text-caption font-semibold">{ru.path.skillMinutes(xp)}</span>
                    <span className="truncate text-caption text-label-secondary">
                      {stage ? ru.path.skillSessions(done, stage.targetSessions) : ru.skills.finished}
                    </span>
                    {due > 0 && <span className="truncate text-caption text-accent">{ru.skills.dueCards(due)}</span>}
                  </>
                }
                front={
                  <>
                    <Ring value={{ ratio, hasPlan: true, color: 'var(--color-ring-green)' }} size="var(--stride-list-icon)" stroke={18} />
                    <span className="mt-auto line-clamp-2 text-body font-semibold">{skill.title}</span>
                    <span className="flex items-center gap-1 text-caption text-label-secondary">
                      <span className="truncate">{stage ? ru.stages[stage.key] : ru.skills.finished}</span>
                      {due > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-accent">
                          <Icon icon={Layers} size={13} />
                          {due}
                        </span>
                      )}
                    </span>
                  </>
                }
              />
            ))}
          </div>
        )}
      </section>

      {archived.length > 0 && (
        <section className="flex flex-col gap-1">
          <button type="button" onClick={toggleArchive} className="touch flex items-center gap-1 self-start px-1 text-body font-medium text-accent">
            <Icon icon={ChevronRight} size={18} className={['transition-transform', showArchive ? 'rotate-90' : ''].join(' ')} />
            {showArchive ? ru.path.archiveHide : ru.path.archiveShow(archived.length)}
          </button>
          <AnimatePresence initial={false}>
            {showArchive && (
              <motion.div variants={m.fade} initial="initial" animate="animate" exit="exit" transition={m.spring}>
                <Card padding={1}>
                  <ul className="flex flex-col">
                    {archived.map((h, i) => (
                      <li key={h.id} className={['flex items-center gap-2 p-1', i > 0 ? 'row-separator-icon' : ''].join(' ')}>
                        <span className="opacity-60">
                          <HabitIcon name={h.icon} color={h.color} size={36} />
                        </span>
                        <span className="flex-1 text-body text-label-secondary">{h.title}</span>
                        <button
                          type="button"
                          className="touch flex items-center gap-0.5 px-1 text-body font-medium text-accent"
                          onClick={() => run(() => restore(h.id), ru.path.restored)}
                        >
                          <Icon icon={ArchiveRestore} size={18} />
                          {ru.path.restore}
                        </button>
                        <button
                          type="button"
                          className="touch flex items-center justify-center text-danger"
                          aria-label={`${ru.path.removeForever}: ${h.title}`}
                          onClick={() => setRemoveId(h.id)}
                        >
                          <Icon icon={Trash2} size={18} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      <Sheet open={actionsFor !== null} onClose={() => setActionsId(null)} label={ru.today.actionsTitle}>
        {actionsFor && (
          <div className="flex flex-col gap-1 px-2 pb-3 pt-1">
            <h2 className="text-title font-bold">{actionsFor.title}</h2>
            <Button
              variant="secondary"
              className="bg-background"
              onClick={() => {
                setEditId(actionsFor.id)
                setActionsId(null)
              }}
            >
              <Icon icon={Pencil} size={20} />
              {ru.today.actionEdit}
            </Button>
            <Button
              variant="secondary"
              className="bg-background text-danger"
              onClick={() => {
                setActionsId(null)
                run(() => archive(actionsFor.id), ru.path.archived)
              }}
            >
              <Icon icon={Archive} size={20} />
              {ru.today.actionArchive}
            </Button>
          </div>
        )}
      </Sheet>
      <HabitEditSheet habit={habits.find((h) => h.habit.id === editId)?.habit ?? null} onClose={() => setEditId(null)} />
      <ConfirmSheet
        open={removeId !== null}
        title={ru.path.removeTitle(archived.find((h) => h.id === removeId)?.title ?? '')}
        message={ru.path.removeHint}
        confirmLabel={ru.path.removeForever}
        danger
        onClose={() => setRemoveId(null)}
        onConfirm={() => {
          if (removeId) run(() => removeForever(removeId), ru.path.removed)
        }}
      />
    </Screen>
  )
}
