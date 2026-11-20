import { useEffect, useState } from 'react'
import type { Skill, Weekday } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Sheet, Slider, WeekdayPicker } from '../../design/components'
import { useSkillStore } from '../../state/skills'
import { useUiStore } from '../../state/ui'

export interface SkillEditSheetProps {
  skill: Skill | null
  onClose: () => void
}

/** Правка навыка: название, цель, дни, длина сессии и этапа. Пройденные этапы не меняются. */
export function SkillEditSheet({ skill, onClose }: SkillEditSheetProps) {
  const update = useSkillStore((s) => s.update)
  const toast = useUiStore((s) => s.toast)
  const [title, setTitle] = useState('')
  const [goal, setGoal] = useState('')
  const [days, setDays] = useState<Weekday[]>([])
  const [minutes, setMinutes] = useState(30)
  const [stageWeeks, setStageWeeks] = useState(3)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!skill) return
    setTitle(skill.title)
    setGoal(skill.goal)
    setDays(skill.days)
    setMinutes(skill.minutesPerSession)
    setStageWeeks(skill.stageWeeks)
  }, [skill])

  const valid = title.trim().length > 0 && days.length > 0
  const planChanged =
    skill !== null && (days.join() !== skill.days.join() || minutes !== skill.minutesPerSession || stageWeeks !== skill.stageWeeks)

  const save = async () => {
    if (!skill || !valid || saving) return
    setSaving(true)
    try {
      await update(skill.id, { title, goal, days, minutesPerSession: minutes, stageWeeks })
      toast(ru.skill.editSaved)
      onClose()
    } catch {
      toast(ru.common.saveError)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={skill !== null} onClose={onClose} label={ru.skill.editTitle}>
      <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{ru.skill.editTitle}</h2>
        <label className="flex flex-col gap-0.5">
          <span className="px-1 text-caption text-label-secondary">{ru.skill.editName}</span>
          <input className="field bg-background" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="px-1 text-caption text-label-secondary">{ru.skill.goal}</span>
          <textarea rows={2} className="field resize-none bg-background" value={goal} onChange={(e) => setGoal(e.target.value)} />
        </label>
        <WeekdayPicker value={days} onChange={setDays} />
        <div className="flex flex-col gap-1 rounded-button bg-background p-1.5">
          <Slider label={ru.skillBuilder.sessionLength} min={10} max={120} step={5} value={minutes} onChange={setMinutes} valueText={ru.common.minutes(minutes)} />
          {skill?.kind === 'skill' && (
            <Slider label={ru.skillBuilder.stageLength} min={2} max={4} value={stageWeeks} onChange={setStageWeeks} valueText={ru.common.weeks(stageWeeks)} />
          )}
        </div>
        {planChanged && <p className="px-1 text-caption text-label-secondary">{ru.skill.editReplan}</p>}
        <Button onClick={() => void save()} disabled={!valid || saving}>
          {ru.common.save}
        </Button>
      </div>
    </Sheet>
  )
}
