import { AlertCircle, ChevronRight } from 'lucide-react'
import { motion } from 'framer-motion'
import { ru } from '../../content/ru'
import { Card, Icon } from '../../design/components'
import { useMotion } from '../../design/motion'

export function OverdueTasksNotice({ count, onOpen }: { count: number; onOpen: () => void }) {
  const motionPreset = useMotion()
  const countLabel = ru.today.overdueCount(count)

  return (
    <motion.button
      type="button"
      aria-label={`${ru.today.overdueTitle}: ${countLabel}. ${ru.today.overdueOpen}`}
      whileTap={motionPreset.pressSoft.whileTap}
      transition={motionPreset.spring}
      onClick={onOpen}
      className="w-full text-left"
    >
      <Card padding={1} className="flex items-center gap-1 border border-warning/30 bg-warning/5">
        <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
          <Icon icon={AlertCircle} size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-caption font-semibold uppercase text-warning">{ru.today.overdueTitle}</span>
          <span className="truncate text-body font-semibold">{countLabel}</span>
        </span>
        <span className="flex shrink-0 items-center gap-0.5 text-caption font-semibold text-accent">
          {ru.today.overdueOpen}
          <Icon icon={ChevronRight} size={18} />
        </span>
      </Card>
    </motion.button>
  )
}
