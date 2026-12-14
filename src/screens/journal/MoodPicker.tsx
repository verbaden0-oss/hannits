import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon, MoodFace, moodColor } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { JournalScore } from '../../state/journal'

const SCORES: readonly JournalScore[] = [1, 2, 3, 4, 5]

/** Пять лиц настроения. С подписями — на экране, без них — в форме записи. */
export function MoodPicker({ value, captions = false, onPick }: {
  value: JournalScore | null
  captions?: boolean
  onPick: (score: JournalScore) => void
}) {
  const m = useMotion()
  // Порог в em зависит от шрифта подписи: пять слов вместе с отступами занимают около 27 em.
  const buttons = (
    <div className={captions ? 'grid grid-cols-1 gap-0.5 @min-[27em]:grid-cols-5' : 'grid grid-cols-5 gap-0.5'}>
      {SCORES.map((score) => {
        const picked = value === score
        return (
          <motion.button
            key={score}
            type="button"
            whileTap={m.press.whileTap}
            transition={m.spring}
            onClick={() => {
              haptic()
              onPick(score)
            }}
            aria-label={ru.journal.moodWords[score - 1]}
            aria-pressed={picked}
            // Рамка и фон выбранного — цвета самого настроения (currentColor).
            style={picked ? { color: moodColor(score) } : undefined}
            className={[
              'touch flex items-center rounded-button transition-colors',
              captions
                ? 'gap-1.5 px-1.5 py-0.5 @min-[27em]:flex-col @min-[27em]:justify-center @min-[27em]:gap-0.5 @min-[27em]:px-0.25 @min-[27em]:py-1'
                : 'justify-center py-1',
              picked ? 'bg-current/15 ring-2 ring-current' : 'control-soft bg-fill',
            ].join(' ')}
          >
            <motion.span
              className={['relative flex shrink-0 transition-opacity duration-200', value === null || picked ? '' : 'opacity-60'].join(' ')}
              initial={false}
              animate={{ scale: picked ? 1.12 : 1 }}
              transition={m.springBounce}
            >
              <MoodFace score={score} />
              {picked && <Icon icon={Check} size={14} strokeWidth={3} className="absolute -right-0.5 -bottom-0.5 rounded-full bg-card text-label" />}
            </motion.span>
            {captions && (
              <span aria-hidden="true" className="text-caption font-medium text-label @min-[27em]:text-tab-label">
                {ru.journal.moodWords[score - 1]}
              </span>
            )}
          </motion.button>
        )
      })}
    </div>
  )
  return captions ? <div className="@container text-tab-label">{buttons}</div> : buttons
}
