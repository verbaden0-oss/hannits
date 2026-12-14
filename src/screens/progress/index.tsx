import { useId, useState, type ReactNode } from 'react'
import { ru } from '../../content/ru'
import { Button, Card, HeatMap, Screen, SectionTitle } from '../../design/components'
import { useProgress } from '../../state/progress'
import { ChatButton } from '../shell/ChatButton'
import { Awards } from './Awards'
import { Insights } from './Insights'
import { Records } from './Records'
import { WeekHero } from './WeekHero'

/** Последние 12 недель по умолчанию; весь год — по раскрытию. */
const HEAT_RECENT_DAYS = 12 * 7

function Section({ title, trailing, children }: { title: string; trailing?: ReactNode; children: ReactNode }) {
  const headingId = useId()
  return (
    <section className="flex flex-col gap-1.5" aria-labelledby={headingId}>
      <SectionTitle trailing={trailing}>
        <span id={headingId}>{title}</span>
      </SectionTitle>
      {children}
    </section>
  )
}

export function ProgressScreen() {
  const { heat, earnedAchievements, lockedAchievements, earnedCount, records, week, votes, moodInsight } = useProgress()
  const [fullHeat, setFullHeat] = useState(false)

  return (
    <Screen title={ru.screens.progress} back="/profile" trailing={<ChatButton />}>
      <Section
        title={ru.progress.weekTitle}
        trailing={<span className="text-caption text-label-secondary">{ru.progress.weekFrom}</span>}
      >
        <WeekHero week={week} />
      </Section>

      <Section title={ru.progress.heatTitle}>
        <Card padding={2}>
          <HeatMap
            days={fullHeat ? heat : heat.slice(-HEAT_RECENT_DAYS)}
            label={fullHeat ? ru.progress.heatTitle : ru.progress.heatRecentLabel}
            stretch={!fullHeat}
            action={
              <Button size="small" variant="secondary" aria-pressed={fullHeat} onClick={() => setFullHeat((v) => !v)}>
                {fullHeat ? ru.progress.heat12 : ru.progress.heatYear}
              </Button>
            }
          />
        </Card>
      </Section>

      <Section
        title={ru.progress.achievementsTitle}
        trailing={
          <span className="text-body font-semibold tabular-nums text-label-secondary">
            {ru.progress.earnedOf(earnedCount, earnedAchievements.length + lockedAchievements.length)}
          </span>
        }
      >
        <Awards earned={earnedAchievements} locked={lockedAchievements} />
      </Section>

      <Insights votes={votes} moodInsight={moodInsight} />
      <Records records={records} />
    </Screen>
  )
}
