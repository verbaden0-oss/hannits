import { useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, Lightbulb, Mail, Trophy, Zap, type LucideIcon } from 'lucide-react'
import { formatDecimal, ru } from '../../content/ru'
import { Card, Disclosure, Icon, SectionTitle, Sources } from '../../design/components'
import { useMotion } from '../../design/motion'
import type { CoachTone } from '../../engine/coach'
import type { ProgressView } from '../../state/progress'
import { useCoach } from '../../state/coach'

/** Цвет точки вывода Наставника по тону. */
const TONE_DOT: Record<CoachTone, string> = {
  calm: 'bg-accent',
  warn: 'bg-warning',
  win: 'bg-ring-green',
  grow: 'bg-ring-blue',
  care: 'bg-ring-red',
}

/** Значок и плашка вывода недели: ловушка, рычаг, рекорд. */
const AI_CARD: Record<'trap' | 'lever' | 'record', { icon: LucideIcon; plate: string }> = {
  trap: { icon: AlertTriangle, plate: 'bg-warning/15 text-warning' },
  lever: { icon: Zap, plate: 'bg-accent-soft text-accent' },
  record: { icon: Trophy, plate: 'bg-ring-green/15 text-ring-green-label' },
}

function Plate({ icon, tone }: { icon: LucideIcon; tone: string }) {
  return (
    <span className={['flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full', tone].join(' ')}>
      <Icon icon={icon} size={20} />
    </span>
  )
}

/** Шапка карточки Наставника: плашка, заголовок и пометка справа. */
function CardHead({ icon, tone, title, badge }: { icon: LucideIcon; tone: string; title: string; badge: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1">
      <div className="flex items-center gap-1">
        <Plate icon={icon} tone={tone} />
        <h3 className="text-body font-semibold">{title}</h3>
      </div>
      <span className="rounded-full bg-fill px-1.5 py-0.5 text-caption font-semibold uppercase tracking-wider text-label-secondary">{badge}</span>
    </div>
  )
}

function Line({ dot, separated = true, children }: { dot: string; separated?: boolean; children: ReactNode }) {
  return (
    <div className={['flex items-start gap-1.5 p-1', separated ? 'row-separator' : ''].join(' ')}>
      <span className={['mt-0.5 size-1.5 shrink-0 rounded-full', dot].join(' ')} aria-hidden="true" />
      <p className="text-body">{children}</p>
    </div>
  )
}

/** Наблюдения: выводы Наставника, настроение, закономерности и голоса. Пусто — секции нет. */
export function Insights({ votes, moodInsight }: Pick<ProgressView, 'votes' | 'moodInsight'>) {
  const m = useMotion()
  const coach = useCoach()
  const [open, setOpen] = useState(false)
  const hasAiInsights = Boolean(coach.aiInsights && coach.aiInsights.cards.length === 3)
  const hasAiMonthly = Boolean(coach.aiMonthly?.letter)
  const hasAdaptive = coach.streakRisks.length > 0 || coach.frictionItems.length > 0 || coach.habitPairs.length > 0
  const hasInsights = hasAiInsights || hasAiMonthly || hasAdaptive || coach.cards.length > 0 || moodInsight !== null || votes.length > 0
  if (!hasInsights) return null

  return (
    <section className="flex flex-col gap-1.5" aria-labelledby="progress-insights-heading">
      <div className="flex flex-col">
        <SectionTitle
          trailing={
            <Disclosure
              compact
              open={open}
              onToggle={() => setOpen((v) => !v)}
              label={open ? ru.progress.insightsHide : ru.progress.insightsShow}
              controls="progress-insights-details"
            />
          }
        >
          <span id="progress-insights-heading">{ru.progress.insightsTitle}</span>
        </SectionTitle>
        <p className="px-1 text-caption text-label-secondary">{ru.progress.insightsHint}</p>
      </div>
      <motion.div
        id="progress-insights-details"
        className={open ? 'flex flex-col gap-1.5' : 'hidden'}
        variants={m.fade}
        initial={false}
        animate={open ? 'animate' : 'initial'}
        transition={m.spring}
      >
        {hasAiInsights && coach.aiInsights ? (
          <>
            {coach.aiInsights.cards.map((card) => (
              <Card key={card.kind} padding={2} className="flex flex-col gap-1">
                <CardHead
                  icon={AI_CARD[card.kind].icon}
                  tone={AI_CARD[card.kind].plate}
                  title={ru.coachAi.insights[card.kind]}
                  badge={ru.coachAi.insights.badge}
                />
                <p className="text-body">{card.text}</p>
              </Card>
            ))}
            <Sources sources={coach.aiInsights.sources} />
          </>
        ) : coach.cards.length > 0 ? (
          <Card padding={1} className="flex flex-col">
            {coach.cards.map((card, index) => (
              <Line key={card.text} dot={TONE_DOT[card.tone]} separated={index > 0}>
                {card.text}
              </Line>
            ))}
          </Card>
        ) : null}
        {coach.aiMonthly && (
          <Card padding={2} className="flex flex-col gap-1 border border-accent/25">
            <CardHead icon={Mail} tone="bg-accent-soft text-accent" title={ru.coachAi.monthly.title} badge={ru.coachAi.monthly.badge} />
            <p className="text-body">{coach.aiMonthly.letter}</p>
            <Sources sources={coach.aiMonthly.sources} />
          </Card>
        )}
        {moodInsight && (
          <Card padding={2} className="flex items-start gap-1">
            <Plate icon={Lightbulb} tone="bg-warning/15 text-warning" />
            <p className="text-body">{ru.progress.moodInsight(formatDecimal(Math.abs(moodInsight.diff)), moodInsight.diff > 0)}</p>
          </Card>
        )}
        {hasAdaptive && (
          <Card padding={1} className="flex flex-col">
            <h3 className="p-1 text-body font-semibold">{ru.progress.adaptiveTitle}</h3>
            {coach.streakRisks.map((item) => (
              <Line key={`risk-${item.habitId}`} dot="bg-warning">
                {ru.progress.streakRiskItem(item.title, item.streak)}
              </Line>
            ))}
            {coach.frictionItems.map((item) => (
              <Line key={`fric-${item.kind}-${item.id}`} dot="bg-accent">
                {item.kind === 'habitMini'
                  ? ru.progress.frictionHabitItem(item.title, item.metric)
                  : ru.progress.frictionTaskItem(item.title, item.metric)}
              </Line>
            ))}
            {coach.habitPairs.map((pair) => (
              <Line key={`pair-${pair.anchorHabitId}-${pair.targetHabitId}`} dot="bg-ring-green">
                {ru.progress.habitPairItem(pair.anchorTitle, pair.targetTitle, pair.ratePct)}
              </Line>
            ))}
          </Card>
        )}
        {votes.length > 0 && (
          <Card padding={1} className="flex flex-col">
            <div className="p-1">
              <h3 className="text-body font-semibold">{ru.progress.votesTitle}</h3>
              <p className="text-caption text-label-secondary">{ru.progress.votesHint}</p>
            </div>
            <ul className="flex flex-col">
              {votes.map((vote) => (
                <li key={vote.identity} className="row-separator flex items-start justify-between gap-2 p-1">
                  <span className="text-body">{vote.identity}</span>
                  <span className="shrink-0 text-body font-bold tabular-nums text-accent">{ru.progress.votes(vote.votes)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </motion.div>
    </section>
  )
}
