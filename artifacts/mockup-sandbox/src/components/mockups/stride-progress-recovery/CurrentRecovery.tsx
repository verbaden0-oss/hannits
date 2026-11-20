import './_group.css'
import { useState } from 'react'
import { HeartHandshake, ListChecks, NotebookPen, Plus, Settings, ShieldCheck, Waves } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatDate, ru } from './_current/ru'
import { recoveryFixture } from './_current/fixtures'
import { Button, Card, Icon, RecoverySheet, Screen, SectionTitle } from './_current/primitives'

type PracticeKey = 'halt' | 'urge' | 'thought' | 'lapse' | 'safety'

const PRACTICES: { key: PracticeKey; icon: LucideIcon }[] = [
  { key: 'halt', icon: HeartHandshake },
  { key: 'urge', icon: Waves },
  { key: 'thought', icon: NotebookPen },
  { key: 'lapse', icon: ListChecks },
  { key: 'safety', icon: ShieldCheck },
]

function Chips({ items }: { items: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((item, index) => (
        <span key={`${item}-${index}`} className="text-caption text-label-secondary">
          {index > 0 ? `· ${item}` : item}
        </span>
      ))}
    </div>
  )
}

function SosHeroCard({ onOpen }: { onOpen: () => void }) {
  return (
    <Card padding={2} className="flex flex-col gap-1.5 border border-ring-blue/30">
      <div className="flex items-start gap-1.5">
        <span className="flex size-[var(--stride-badge)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
          <Icon icon={Waves} size={22} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="text-title font-bold">{ru.plan.recovery.sosTitle}</h2>
          <p className="text-caption text-label-secondary">{ru.plan.recovery.sosHint}</p>
        </div>
      </div>
      <Button onClick={onOpen}>
        <Icon icon={Waves} size={20} />
        {ru.plan.recovery.sosAction}
      </Button>
    </Card>
  )
}

export function CurrentRecovery() {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [safetyOpen, setSafetyOpen] = useState(false)
  const [urgeOpen, setUrgeOpen] = useState(false)
  const [lapseOpen, setLapseOpen] = useState(false)
  const [thoughtOpen, setThoughtOpen] = useState(false)
  const [toast, setToast] = useState('')
  const view = recoveryFixture
  const plan = view.plan
  const money = view.saved === null ? null : `${view.saved.toLocaleString('ru-RU')} ${plan.currency}`

  const addPractice = (key: PracticeKey) => {
    setToast(`${ru.plan.recovery.practice[key].title} · ${ru.plan.recovery.practiceAdded}`)
    window.setTimeout(() => setToast(''), 2600)
  }

  const openPractice = (key: PracticeKey) => {
    if (key === 'halt' || key === 'safety') setSafetyOpen(true)
    else if (key === 'urge') setUrgeOpen(true)
    else if (key === 'lapse') setLapseOpen(true)
    else setThoughtOpen(true)
  }

  return (
    <div className="stride-current ambient relative h-full min-h-screen overflow-hidden">
      <main className="h-full">
        <Screen
          title={ru.plan.recovery.title}
          subtitle={ru.plan.recovery.subtitle}
          back="/today"
          trailing={
            <button type="button" onClick={() => setSettingsOpen(true)} aria-label={ru.plan.recovery.settingsTitle} className="touch flex items-center justify-center text-accent">
              <Icon icon={Settings} size={22} />
            </button>
          }
        >
          <SosHeroCard onOpen={() => setUrgeOpen(true)} />

          <Card padding={2} className="flex items-center gap-2">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-caption font-semibold uppercase text-label-secondary">{ru.plan.recovery.cleanTitle}</span>
              <span className="text-large-title font-bold tabular-nums">{view.days}</span>
              {view.best > 0 && <span className="text-caption text-label-secondary">{ru.plan.recovery.cleanBest(view.best)}</span>}
              {plan.startedAt && <span className="text-caption text-label-secondary">{ru.plan.recovery.cleanSince(formatDate(plan.startedAt))}</span>}
            </div>
            {money && (
              <div className="flex flex-col items-end text-right">
                <span className="text-title font-bold tabular-nums text-ring-green-label">{money}</span>
                <span className="text-caption text-label-secondary">{ru.plan.recovery.savedHint}</span>
              </div>
            )}
          </Card>

          <div className="flex flex-col gap-1">
            <Button variant="secondary" onClick={() => setSafetyOpen(true)}>
              <Icon icon={ShieldCheck} size={20} />
              {ru.plan.recovery.safetyOpen}
            </Button>
          </div>

          <Card padding={2} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <h2 className="text-title font-bold">{ru.plan.recovery.valuesTitle}</h2>
              <button type="button" onClick={() => setSettingsOpen(true)} className="touch text-body font-medium text-accent">
                {ru.plan.recovery.editPlan}
              </button>
            </div>
            {plan.values.length > 0 ? <Chips items={plan.values} /> : <p className="text-caption text-label-secondary">{ru.plan.recovery.valuesHint}</p>}
            {plan.warningSigns.length > 0 && (
              <>
                <span className="text-body font-semibold">{ru.plan.recovery.warningTitle}</span>
                <Chips items={plan.warningSigns} />
              </>
            )}
            {plan.triggers.length > 0 && (
              <>
                <span className="text-body font-semibold">{ru.plan.recovery.triggersTitle}</span>
                <Chips items={plan.triggers} />
              </>
            )}
            {plan.barriers.length > 0 && (
              <>
                <span className="text-body font-semibold">{ru.plan.recovery.barriersTitle}</span>
                <Chips items={plan.barriers} />
              </>
            )}
          </Card>

          <SectionTitle>{ru.plan.recovery.practicesTitle}</SectionTitle>
          <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.practicesHint}</p>
          <Card padding={1}>
            <ul className="flex flex-col">
              {PRACTICES.map(({ key, icon }, index) => (
                <li key={key} className={index > 0 ? 'row-separator-icon' : ''}>
                  <div className="flex items-center gap-1 p-1">
                    <button type="button" onClick={() => openPractice(key)} className="touch flex min-w-0 flex-1 items-center gap-1 text-left">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                        <Icon icon={icon} size={18} />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-body font-semibold">{ru.plan.recovery.practice[key].title}</span>
                        <span className="truncate text-caption text-label-secondary">{ru.plan.recovery.practice[key].hint}</span>
                      </span>
                    </button>
                    <button type="button" onClick={() => addPractice(key)} aria-label={ru.plan.recovery.addPractice} className="touch flex shrink-0 items-center justify-center text-accent">
                      <Icon icon={Plus} size={18} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <section className="flex flex-col gap-1">
            <SectionTitle>{ru.plan.recovery.urgeTitle}</SectionTitle>
            {view.urges.length === 0 ? (
              <Card padding={2}>
                <p className="text-body text-label-secondary">{ru.plan.recovery.urgeEmpty}</p>
              </Card>
            ) : (
              <Card padding={2} className="flex flex-col gap-1">
                <p className="text-caption text-label-secondary">
                  {ru.plan.recovery.urgeCount(view.patterns.total)} · {ru.plan.recovery.urgeAverage(String(view.patterns.average).replace('.', ','))}
                </p>
                <p className="text-caption text-label-secondary">{ru.plan.recovery.urgeHigh(view.highUrges)}</p>
                <ul className="flex flex-col">
                  {view.urges.slice(0, 5).map((entry, index) => (
                    <li key={`${entry.date}-${entry.urge}-${index}`} className={['flex items-center gap-1 py-1', index > 0 ? 'row-separator-icon' : ''].join(' ')}>
                      <span className="flex-1 truncate text-body">{entry.urge}</span>
                      <span className="text-caption tabular-nums text-label-secondary">{entry.intensity}/10</span>
                      <span className="text-caption text-label-secondary">{formatDate(entry.date)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>

          {(view.reviews.length > 0 || view.thoughts.length > 0) && (
            <section className="flex flex-col gap-1">
              <SectionTitle>{ru.plan.recovery.reviewsTitle}</SectionTitle>
              {view.reviews.length === 0 ? (
                <Card padding={2}>
                  <p className="text-body text-label-secondary">{ru.plan.recovery.reviewsEmpty}</p>
                </Card>
              ) : (
                <Card padding={1}>
                  <ul className="flex flex-col">
                    {view.reviews.slice(-3).reverse().map((review, index) => (
                      <li key={review.id} className={['flex flex-col gap-0.5 p-1', index > 0 ? 'row-separator-icon' : ''].join(' ')}>
                        <span className="text-caption text-label-secondary">{formatDate(review.date)}</span>
                        <span className="line-clamp-2 text-body">{review.whatHappened}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
              <button type="button" onClick={() => setLapseOpen(true)} className="touch self-start px-1 text-body font-medium text-accent">
                {ru.plan.recovery.lapse.title}
              </button>
              <p className="px-1 text-caption text-label-secondary">
                {ru.plan.recovery.thoughtsTitle}: {view.thoughts.length}
              </p>
              <button type="button" onClick={() => setThoughtOpen(true)} className="touch self-start px-1 text-body font-medium text-accent">
                {ru.plan.recovery.thought.title}
              </button>
            </section>
          )}

          <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>
        </Screen>
      </main>
      {toast && (
        <div role="status" className="glass fixed inset-x-3 bottom-3 z-40 rounded-card border border-separator px-2 py-1 text-body font-medium shadow-lg">
          {toast}
        </div>
      )}
      {safetyOpen && (
        <RecoverySheet
          title={ru.plan.recovery.safetyOpen}
          description={`${ru.plan.recovery.practice.safety.hint} ${ru.plan.recovery.disclaimer}`}
          onClose={() => setSafetyOpen(false)}
        />
      )}
      {urgeOpen && (
        <RecoverySheet
          title={ru.plan.recovery.urgeTitle}
          description={`${ru.plan.recovery.practice.urge.hint} ${ru.plan.recovery.urgeCount(view.patterns.total)} записей в локальном примере.`}
          onClose={() => setUrgeOpen(false)}
        />
      )}
      {lapseOpen && (
        <RecoverySheet title={ru.plan.recovery.lapse.title} description={ru.plan.recovery.practice.lapse.hint} onClose={() => setLapseOpen(false)} />
      )}
      {thoughtOpen && (
        <RecoverySheet title={ru.plan.recovery.thought.title} description={ru.plan.recovery.practice.thought.hint} onClose={() => setThoughtOpen(false)} />
      )}
      {settingsOpen && (
        <RecoverySheet title={ru.plan.recovery.settingsTitle} description={ru.plan.recovery.valuesHint} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  )
}
