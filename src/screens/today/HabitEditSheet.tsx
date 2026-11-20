import { useEffect, useState } from 'react'
import type { Habit, Weekday } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, HABIT_COLORS, Sheet, Toggle, WeekdayPicker, habitColor } from '../../design/components'
import { useHabitStore } from '../../state/habits'
import { enableNotifications } from '../../state/reminders'
import { useUiStore } from '../../state/ui'

const DEFAULT_TIME = '08:00'

export interface HabitEditSheetProps {
  habit: Habit | null
  onClose: () => void
}

/** Правка привычки после создания: название, мини/цель (у своей), дни, время, цвет. */
export function HabitEditSheet({ habit, onClose }: HabitEditSheetProps) {
  const update = useHabitStore((s) => s.update)
  const reload = useHabitStore((s) => s.load)
  const toast = useUiStore((s) => s.toast)

  const [title, setTitle] = useState('')
  const [mini, setMini] = useState('')
  const [full, setFull] = useState('')
  const [days, setDays] = useState<Weekday[]>([])
  const [remind, setRemind] = useState(false)
  const [time, setTime] = useState(DEFAULT_TIME)
  const [color, setColor] = useState('blue')
  // План из конструктора — живые данные: их можно поправить, и они видны в шторке и напоминаниях.
  const [anchor, setAnchor] = useState('')
  const [place, setPlace] = useState('')
  const [fallback, setFallback] = useState('')
  const [allowance, setAllowance] = useState('')
  const [counterOn, setCounterOn] = useState(false)
  const [target, setTarget] = useState(8)
  const [unit, setUnit] = useState('')
  const [weeklyOn, setWeeklyOn] = useState(false)
  const [weeklyTimes, setWeeklyTimes] = useState(3)

  useEffect(() => {
    if (!habit) return
    setTitle(habit.title)
    setMini(habit.mini)
    setFull(habit.full)
    setDays(habit.days)
    setRemind(habit.time !== null)
    setTime(habit.time ?? DEFAULT_TIME)
    setColor(habit.color)
    setAnchor(habit.anchor ?? '')
    setPlace(habit.place ?? '')
    setFallback(habit.fallback ?? '')
    setAllowance(habit.allowance ?? '')
    setCounterOn(habit.targetCount != null && habit.targetCount >= 2)
    setTarget(habit.targetCount && habit.targetCount >= 2 ? habit.targetCount : 8)
    setUnit(habit.unit ?? '')
    setWeeklyOn(habit.weeklyTarget != null && habit.weeklyTarget >= 1)
    setWeeklyTimes(habit.weeklyTarget && habit.weeklyTarget >= 1 ? habit.weeklyTarget : 3)
  }, [habit])

  const custom = habit?.catalogId === null
  const valid = title.trim().length > 0 && days.length > 0 && (!custom || (mini.trim().length > 0 && full.trim().length > 0))

  const save = async () => {
    if (!habit || !valid) return
    const patch: Partial<Habit> = {
      title: title.trim(),
      days,
      time: remind ? time : null,
      color,
      anchor: anchor.trim() || null,
      place: place.trim() || null,
      fallback: fallback.trim() || null,
      allowance: allowance.trim() || null,
      targetCount: counterOn && target >= 2 ? Math.round(target) : null,
      unit: counterOn ? unit.trim() || null : null,
      weeklyTarget: weeklyOn && weeklyTimes >= 1 ? Math.round(weeklyTimes) : null,
    }
    if (custom) {
      patch.mini = mini.trim()
      patch.full = full.trim()
      patch.progression = [mini.trim(), full.trim()]
    }
    await update(habit.id, patch)
    // Дни недели влияют на серию — пересчитываем.
    if (habit.days.join() !== days.join()) await reload()
    toast(ru.today.editSaved)
    onClose()
  }

  return (
    <Sheet open={habit !== null} onClose={onClose} label={ru.today.editTitle}>
      <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{ru.today.editTitle}</h2>
        <label className="flex flex-col gap-0.5">
          <span className="px-1 text-caption text-label-secondary">{ru.today.editTitleLabel}</span>
          <input className="field bg-background" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        {custom && (
          <>
            <label className="flex flex-col gap-0.5">
              <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.miniLabel}</span>
              <input className="field bg-background" value={mini} onChange={(e) => setMini(e.target.value)} />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.fullLabel}</span>
              <input className="field bg-background" value={full} onChange={(e) => setFull(e.target.value)} />
            </label>
          </>
        )}
        <WeekdayPicker value={days} onChange={setDays} />
        {(
          [
            [ru.today.planAnchor, anchor, setAnchor, ru.habitBuilder.anchorCustom],
            [ru.habitBuilder.placeLabel, place, setPlace, ru.habitBuilder.placePlaceholder],
            [ru.habitBuilder.fallbackLabel, fallback, setFallback, ru.habitBuilder.fallbackPlaceholder],
            [ru.habitBuilder.allowanceLabel, allowance, setAllowance, ru.habitBuilder.allowancePlaceholder],
          ] as const
        ).map(([label, value, setValue, placeholder]) => (
          <label key={label} className="flex flex-col gap-0.5">
            <span className="px-1 text-caption text-label-secondary">{label}</span>
            <input className="field bg-background" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} />
          </label>
        ))}
        <div className="flex flex-col gap-1 rounded-button bg-background p-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-body">{ru.today.counterToggle}</span>
            <Toggle checked={counterOn} onChange={setCounterOn} label={ru.today.counterToggle} />
          </div>
          {counterOn && (
            <div className="flex gap-1">
              <label className="flex flex-1 flex-col gap-0.5">
                <span className="px-1 text-caption text-label-secondary">{ru.today.counterTargetLabel}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={99}
                  className="field bg-card"
                  value={target}
                  onChange={(e) => setTarget(Math.max(2, Math.min(99, Number(e.target.value) || 2)))}
                  aria-label={ru.today.counterTargetLabel}
                />
              </label>
              <label className="flex flex-1 flex-col gap-0.5">
                <span className="px-1 text-caption text-label-secondary">{ru.today.counterUnitLabel}</span>
                <input className="field bg-card" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={ru.today.counterUnitPlaceholder} />
              </label>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1 rounded-button bg-background p-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-body">{ru.today.weeklyToggle}</span>
            <Toggle checked={weeklyOn} onChange={setWeeklyOn} label={ru.today.weeklyToggle} />
          </div>
          {weeklyOn && (
            <label className="flex flex-col gap-0.5">
              <span className="px-1 text-caption text-label-secondary">{ru.today.weeklyTimesLabel}</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={7}
                className="field bg-card"
                value={weeklyTimes}
                onChange={(e) => setWeeklyTimes(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
                aria-label={ru.today.weeklyTimesLabel}
              />
            </label>
          )}
        </div>
        <div className="flex flex-col gap-1 rounded-button bg-background p-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-body">{ru.habitBuilder.reminderToggle}</span>
            <Toggle
              checked={remind}
              onChange={(on) => {
                setRemind(on)
                if (on) void enableNotifications()
              }}
              label={ru.habitBuilder.reminderToggle}
            />
          </div>
          {remind && (
            <input
              type="time"
              className="field"
              value={time}
              onChange={(e) => setTime(e.target.value || DEFAULT_TIME)}
              aria-label={ru.habitBuilder.timeLabel}
            />
          )}
        </div>
        <div className="flex justify-between" role="radiogroup" aria-label={ru.habitBuilder.colorLabel}>
          {HABIT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={ru.colors[c]}
              onClick={() => setColor(c)}
              className="touch flex items-center justify-center"
            >
              <span
                className={['size-[var(--stride-swatch)] rounded-full', color === c ? 'ring-2 ring-offset-2 ring-offset-card' : ''].join(' ')}
                style={{ backgroundColor: habitColor(c), ['--tw-ring-color' as string]: habitColor(c) }}
              />
            </button>
          ))}
        </div>
        <Button onClick={() => void save()} disabled={!valid}>
          {ru.common.save}
        </Button>
      </div>
    </Sheet>
  )
}
