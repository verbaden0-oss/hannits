import { useState } from 'react'
import { motion } from 'framer-motion'
import { CalendarCheck, Flame, Timer, type LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Disclosure, Icon, SectionTitle } from '../../design/components'
import { useMotion } from '../../design/motion'
import type { ProgressView } from '../../state/progress'

const PLATE = 'flex size-[var(--stride-list-icon)] items-center justify-center rounded-full'

function RecordCell({ icon, plate, value, label }: { icon: LucideIcon; plate: string; value: number; label: string }) {
  return (
    <li className="flex min-w-min flex-1 flex-col items-start gap-0.5 rounded-button bg-inset p-1">
      <span className={[PLATE, plate].join(' ')}>
        <Icon icon={icon} size={20} />
      </span>
      <span className="mt-0.5 text-title font-bold tabular-nums">{value}</span>
      <span className="text-caption text-label-secondary">{label}</span>
    </li>
  )
}

/** Рекорды за всё время: свёрнуты, чтобы не спорить с итогами недели. */
export function Records({ records }: { records: ProgressView['records'] }) {
  const m = useMotion()
  const [open, setOpen] = useState(false)

  return (
    <section className="flex flex-col gap-1.5" aria-labelledby="progress-records-heading">
      <SectionTitle
        trailing={
          <Disclosure
            compact
            open={open}
            onToggle={() => setOpen((v) => !v)}
            label={open ? ru.progress.recordsHide : ru.progress.recordsShow}
            controls="progress-records-details"
          />
        }
      >
        <span id="progress-records-heading">{ru.progress.recordsTitle}</span>
      </SectionTitle>
      <motion.div
        id="progress-records-details"
        className={open ? '' : 'hidden'}
        variants={m.fade}
        initial={false}
        animate={open ? 'animate' : 'initial'}
        transition={m.spring}
      >
        <Card padding={2}>
          <ul className="flex flex-wrap gap-1">
            <RecordCell icon={Flame} plate="bg-warning/15 text-warning" value={records.bestStreak} label={ru.progress.recordStreak} />
            <RecordCell icon={CalendarCheck} plate="bg-ring-red/15 text-ring-red-label" value={records.doneDays} label={ru.progress.recordDays} />
            <RecordCell icon={Timer} plate="bg-ring-green/15 text-ring-green-label" value={records.minutes} label={ru.progress.recordMinutes} />
          </ul>
        </Card>
      </motion.div>
    </section>
  )
}
