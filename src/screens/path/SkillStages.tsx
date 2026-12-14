import { motion } from 'framer-motion'
import { useMotion } from '../../design/motion'

export interface SkillStagesProps {
  /** Сколько этапов в плане. */
  total: number
  /** Индекс текущего этапа; равен total — план пройден. */
  current: number
  /** Доля сессий текущего этапа 0..1. */
  ratio: number
  /** Текст для скринридера: всё, что показывает полоса. */
  label: string
}

/** Этапы навыка: один сегмент — один этап. Пройденные залиты, текущий заполняется сессиями, будущие пустые. */
export function SkillStages({ total, current, ratio, label }: SkillStagesProps) {
  const m = useMotion()
  return (
    <span role="img" aria-label={label} className={['flex min-w-0 flex-1 items-center', total > 8 ? 'gap-0.25' : 'gap-0.5'].join(' ')}>
      {Array.from({ length: total }, (_, i) => {
        const fill = i < current ? 1 : i === current ? Math.min(1, Math.max(0, ratio)) : 0
        return (
          <span
            key={i}
            className={['h-1 min-w-0 flex-1 overflow-hidden rounded-full', i === current ? 'bg-ring-green/25' : 'bg-fill control-track'].join(' ')}
          >
            <motion.span
              className="block size-full rounded-full bg-ring-green"
              initial={false}
              animate={{ x: `${(fill - 1) * 100}%` }}
              transition={m.springGentle}
            />
          </span>
        )
      })}
    </span>
  )
}
