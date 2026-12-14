import { motion } from 'framer-motion'
import { useMotion } from '../../design/motion'

/** Шаги отрезками. Декоративно: «Шаг N из M» стоит текстом под заголовком. */
export function StepProgress({ step, total }: { step: number; total: number }) {
  const m = useMotion()
  return (
    <div className="flex gap-0.5" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="h-[var(--stride-progress-height)] flex-1 overflow-hidden rounded-full bg-toggle-off">
          <motion.span
            className="block h-full rounded-full bg-accent"
            initial={false}
            animate={{ width: i < step ? '100%' : '0%' }}
            transition={m.springGentle}
          />
        </span>
      ))}
    </div>
  )
}
