import { useEffect, useState } from 'react'
import type { Habit } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Sheet } from '../../design/components'
import { useHabitStore } from '../../state/habits'
import { useUiStore } from '../../state/ui'

export interface WoopSheetProps {
  habit: Habit | null
  onClose: () => void
}

/**
 * Мастер «План на трудный день» (WOOP / намерения реализации): назвать препятствие и
 * зафиксировать резервный шаг «Если [препятствие], то [микро-действие]». Без осуждения.
 */
export function WoopSheet({ habit, onClose }: WoopSheetProps) {
  const update = useHabitStore((s) => s.update)
  const toast = useUiStore((s) => s.toast)
  const [obstacle, setObstacle] = useState('')
  const [plan, setPlan] = useState('')

  useEffect(() => {
    if (!habit) return
    setObstacle(habit.obstacle ?? '')
    setPlan(habit.fallback ?? '')
  }, [habit])

  const save = async () => {
    if (!habit) return
    try {
      await update(habit.id, { obstacle: obstacle.trim() || null, fallback: plan.trim() || null })
      toast(ru.woop.saved)
      onClose()
    } catch {
      toast(ru.common.saveError)
    }
  }

  return (
    <Sheet open={habit !== null} onClose={onClose} label={ru.woop.title}>
      <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{ru.woop.title}</h2>
        <p className="text-caption text-label-secondary">{ru.woop.intro}</p>
        {habit && <p className="text-body font-medium">{ru.woop.wish(habit.title)}</p>}
        <label className="flex flex-col gap-0.5">
          <span className="px-1 text-caption text-label-secondary">{ru.woop.obstacleLabel}</span>
          <input className="field bg-background" value={obstacle} onChange={(e) => setObstacle(e.target.value)} placeholder={ru.woop.obstaclePlaceholder} />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="px-1 text-caption text-label-secondary">{ru.woop.planLabel}</span>
          <input className="field bg-background" value={plan} onChange={(e) => setPlan(e.target.value)} placeholder={ru.woop.planPlaceholder} />
        </label>
        <Button onClick={() => void save()} disabled={!obstacle.trim() && !plan.trim()}>
          {ru.common.save}
        </Button>
      </div>
    </Sheet>
  )
}
