import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Award, Lock } from 'lucide-react'
import { formatDate, ru } from '../../content/ru'
import { today } from '../../engine/dates'
import { Card, Disclosure, Icon, RingBadge } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { AchievementRow } from '../../state/progress'

interface MedalProps {
  award: AchievementRow
  selected: boolean
  inGrid?: boolean
  onPress: () => void
}

const MEDAL_TINT = 'color-mix(in srgb, var(--stride-color-habit-orange) 16%, transparent)'

/** Медаль: полученная — полное кольцо с наградой, закрытая — замок и доля серии (если она есть). */
function Medal({ award, selected, inGrid = false, onPress }: MedalProps) {
  const m = useMotion()
  const { progress } = award
  const earned = award.earnedAt !== null
  const date = award.earnedAt ? formatDate(award.earnedAt, Number(today().slice(0, 4))) : null
  const streak = !earned && progress ? ru.progress.awardStreak(progress.value, progress.target) : null
  const value = earned
    ? { ratio: 1, hasPlan: true, color: 'var(--stride-color-habit-orange)' }
    : progress
      ? { ratio: progress.value / progress.target, hasPlan: true, color: 'var(--color-accent)' }
      : // Награда за один раз: доли нет, кольцо спокойное и закрытое
        { ratio: 1, hasPlan: false, color: 'var(--color-accent)' }

  return (
    <motion.button
      type="button"
      whileTap={m.press.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        onPress()
      }}
      aria-pressed={selected}
      aria-label={ru.progress.awardLabel(award.title, award.hint, date ? ru.progress.achievementUnlocked(date) : streak)}
      className={[
        'touch flex min-w-min flex-col items-center justify-start gap-0.5 rounded-button p-1 text-center',
        inGrid ? '' : 'flex-1 basis-1/4',
        selected ? 'bg-inset' : '',
      ].join(' ')}
    >
      <span
        className="mb-0.5 flex rounded-full"
        style={earned ? { backgroundColor: MEDAL_TINT, color: 'var(--stride-color-habit-orange)' } : undefined}
      >
        <RingBadge value={value} label={award.title}>
          <Icon
            icon={earned ? Award : Lock}
            size={earned ? 26 : 20}
            className={earned ? undefined : 'text-label-secondary'}
          />
        </RingBadge>
      </span>
      <span className="text-caption font-semibold">{award.title}</span>
      {(date ?? streak) && <span className="text-tab-label text-label-secondary tabular-nums">{date ?? streak}</span>}
    </motion.button>
  )
}

/** Полка медалей: касание медали показывает ниже, за что она. */
function MedalShelf({ awards }: { awards: AchievementRow[] }) {
  const m = useMotion()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = awards.find((a) => a.id === selectedId) ?? null
  const useTwoByTwo = awards.length === 4

  return (
    <Card padding={1} className="flex flex-col gap-1">
      <div className={useTwoByTwo ? 'grid grid-cols-2 gap-1' : 'flex flex-wrap gap-1'}>
        {awards.map((a) => (
          <Medal key={a.id} award={a} inGrid={useTwoByTwo} selected={a.id === selectedId} onPress={() => setSelectedId((prev) => (prev === a.id ? null : a.id))} />
        ))}
      </div>
      <motion.p
        key={selected?.id ?? 'hint'}
        variants={m.fade}
        initial="initial"
        animate="animate"
        transition={m.spring}
        className="rounded-button bg-inset px-1.5 py-1 text-center text-caption text-label-secondary"
      >
        {selected ? (
          <>
            <span className="font-semibold text-label">{selected.title}</span> · {selected.hint}
            {selected.earnedAt === null && selected.progress && selected.progress.value > 0 && `. ${ru.progress.awardBest(selected.progress.value)}`}
          </>
        ) : (
          ru.progress.awardHint
        )}
      </motion.p>
    </Card>
  )
}

/** Достижения: полученные медали сразу, остальные — по раскрытию. */
export function Awards({ earned, locked }: { earned: AchievementRow[]; locked: AchievementRow[] }) {
  const m = useMotion()
  const [showLocked, setShowLocked] = useState(false)

  return (
    <>
      {earned.length === 0 ? (
        <Card padding={2} className="flex items-center gap-1.5">
          <span
            className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: MEDAL_TINT, color: 'var(--stride-color-habit-orange)' }}
          >
            <Icon icon={Award} size={20} />
          </span>
          <p className="text-body text-label-secondary">{ru.progress.earnedNone}</p>
        </Card>
      ) : (
        <MedalShelf awards={earned} />
      )}
      {locked.length > 0 && (
        <>
          <Disclosure
            open={showLocked}
            onToggle={() => setShowLocked((v) => !v)}
            label={showLocked ? ru.progress.lockedHide : ru.progress.lockedShow(locked.length)}
            controls="progress-locked-details"
          />
          <AnimatePresence initial={false}>
            {showLocked && (
              <motion.div id="progress-locked-details" variants={m.fade} initial="initial" animate="animate" exit="exit" transition={m.spring}>
                <MedalShelf awards={locked} />
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </>
  )
}
