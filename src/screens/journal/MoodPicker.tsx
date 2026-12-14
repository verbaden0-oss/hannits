import { motion } from 'framer-motion'
import { ru } from '../../content/ru'
import { MoodFace, moodColor } from '../../design/components'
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
  return (
    <div className="flex items-stretch justify-between gap-0.5">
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
              'touch flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-button px-0.25 py-1 transition-colors',
              picked ? 'bg-current/15 ring-2 ring-current' : 'control-soft bg-fill',
            ].join(' ')}
          >
            <motion.span
              className={['flex transition-opacity duration-200', value === null || picked ? '' : 'opacity-60'].join(' ')}
              initial={false}
              animate={{ scale: picked ? 1.12 : 1 }}
              transition={m.springBounce}
            >
              <MoodFace score={score} />
            </motion.span>
            {captions && (
              <span aria-hidden="true" className="w-full truncate text-center text-tab-label font-medium text-label-secondary">
                {ru.journal.moodWords[score - 1]}
              </span>
            )}
          </motion.button>
        )
      })}
    </div>
  )
}
