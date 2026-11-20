import { useState } from 'react'
import { HeartHandshake, LifeBuoy, ListChecks, NotebookPen, Phone, Plus, Settings, ShieldCheck, Waves } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { PracticeKey } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, Icon, Screen, SectionTitle } from '../../design/components'
import { cleanStart } from '../../engine/recovery'
import { today } from '../../engine/dates'
import { useRecoveryView } from '../../state/planView'
import { useRecoveryStore } from '../../state/recovery'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { LapseReviewSheet } from './LapseReviewSheet'
import { QuickUrgeSheet } from './QuickUrgeSheet'
import { RecoverySettingsSheet } from './RecoverySettingsSheet'
import { SafetyPlanSheet } from './SafetyPlanSheet'
import { ThoughtRecordSheet } from './ThoughtRecordSheet'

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
      {items.map((item, i) => (
        <span key={`${item}-${i}`} className="rounded-full bg-background px-2 py-0.5 text-caption text-label">
          {item}
        </span>
      ))}
    </div>
  )
}

/**
 * «Восстановление» — добровольный режим внутри «Плана». Данные остаются на устройстве,
 * приложение не ставит диагноз и не заменяет терапию.
 */
export function RecoveryScreen() {
  const view = useRecoveryView()
  const setEnabled = useRecoveryStore((s) => s.setEnabled)
  const addTask = useTaskStore((s) => s.add)
  const toast = useUiStore((s) => s.toast)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [safetyOpen, setSafetyOpen] = useState(false)
  const [urgeOpen, setUrgeOpen] = useState(false)
  const [lapseOpen, setLapseOpen] = useState(false)
  const [thoughtOpen, setThoughtOpen] = useState(false)

  const plan = view.plan
  const start = cleanStart(plan)
  const money = view.saved === null ? null : `${view.saved.toLocaleString('ru-RU')} ${plan.currency}`

  const addPractice = (key: PracticeKey) => {
    const title = ru.plan.recovery.practice[key].title
    void addTask({ title, date: today(), practiceKey: key }).then(() => toast(ru.plan.recovery.practiceAdded))
  }

  const openPractice = (key: PracticeKey) => {
    if (key === 'halt' || key === 'safety') setSafetyOpen(true)
    else if (key === 'urge') setUrgeOpen(true)
    else if (key === 'lapse') setLapseOpen(true)
    else setThoughtOpen(true)
  }

  if (!plan.enabled) {
    return (
      <Screen title={ru.plan.recovery.title} subtitle={ru.plan.recovery.subtitle} back="/plan">
        <Card padding={2} className="flex flex-col items-start gap-1">
          <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
            <Icon icon={LifeBuoy} size={22} />
          </span>
          <p className="text-title font-bold">{ru.plan.recovery.enableTitle}</p>
          <p className="text-body text-label-secondary">{ru.plan.recovery.intro}</p>
          <Button
            onClick={() => {
              void setEnabled(true).then(() => toast(ru.plan.recovery.enabledToast))
            }}
          >
            {ru.plan.recovery.enable}
          </Button>
          <p className="text-caption text-label-secondary">{ru.plan.recovery.enableHint}</p>
          <p className="text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>
        </Card>
      </Screen>
    )
  }

  return (
    <Screen
      title={ru.plan.recovery.title}
      subtitle={ru.plan.recovery.subtitle}
      back="/plan"
      trailing={
        <button type="button" onClick={() => setSettingsOpen(true)} aria-label={ru.plan.recovery.settingsTitle} className="touch flex items-center justify-center text-accent">
          <Icon icon={Settings} size={22} />
        </button>
      }
    >
      <Card padding={2} className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-caption font-semibold uppercase text-label-secondary">{ru.plan.recovery.cleanTitle}</span>
          <span className="text-large-title font-bold tabular-nums">{view.days}</span>
          {view.best > 0 && <span className="text-caption text-label-secondary">{ru.plan.recovery.cleanBest(view.best)}</span>}
          {start && <span className="text-caption text-label-secondary">{ru.plan.recovery.cleanSince(formatDate(start))}</span>}
        </div>
        {money && (
          <div className="flex flex-col items-end text-right">
            <span className="text-title font-bold text-ring-green-label">{money}</span>
            <span className="text-caption text-label-secondary">{ru.plan.recovery.savedHint}</span>
          </div>
        )}
      </Card>

      <div className="flex flex-col gap-1">
        <Button onClick={() => setSafetyOpen(true)}>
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

      <SectionTitle>{ru.plan.recovery.contactsTitle}</SectionTitle>
      <Card padding={1}>
        <ul className="flex flex-col">
          {plan.supportContacts.map((contact, i) => (
            <li key={contact.id} className={i > 0 ? 'row-separator-icon' : ''}>
              <a href={`tel:${contact.phone}`} className="touch flex items-center gap-1 p-1 text-body text-accent">
                <Icon icon={Phone} size={18} />
                <span className="flex-1">{contact.name}</span>
                <span className="text-caption text-label-secondary">{ru.plan.recovery.roles[contact.role]}</span>
              </a>
            </li>
          ))}
          {plan.emergencyNumber && (
            <li className={plan.supportContacts.length > 0 ? 'row-separator-icon' : ''}>
              <a href={`tel:${plan.emergencyNumber}`} className="touch flex items-center gap-1 p-1 text-body font-semibold text-danger">
                <Icon icon={Phone} size={18} />
                <span className="flex-1">{ru.plan.recovery.emergency}</span>
                <span>{plan.emergencyNumber}</span>
              </a>
            </li>
          )}
          {plan.supportContacts.length === 0 && !plan.emergencyNumber && (
            <li className="p-1">
              <button type="button" onClick={() => setSettingsOpen(true)} className="touch text-body text-accent">
                {ru.plan.recovery.addContact}
              </button>
            </li>
          )}
        </ul>
      </Card>

      <SectionTitle>{ru.plan.recovery.practicesTitle}</SectionTitle>
      <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.practicesHint}</p>
      <Card padding={1}>
        <ul className="flex flex-col">
          {PRACTICES.map(({ key, icon }, i) => (
            <li key={key} className={i > 0 ? 'row-separator-icon' : ''}>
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
              {view.urges.slice(0, 5).map((entry, i) => (
                <li key={`${entry.date}-${entry.urge}-${i}`} className={['flex items-center gap-1 py-1', i > 0 ? 'row-separator-icon' : ''].join(' ')}>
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
                {view.reviews
                  .slice(-3)
                  .reverse()
                  .map((review, i) => (
                    <li key={review.id} className={['flex flex-col gap-0.5 p-1', i > 0 ? 'row-separator-icon' : ''].join(' ')}>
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

      <SafetyPlanSheet open={safetyOpen} onClose={() => setSafetyOpen(false)} onUrge={() => setUrgeOpen(true)} />
      <QuickUrgeSheet open={urgeOpen} onClose={() => setUrgeOpen(false)} />
      <LapseReviewSheet open={lapseOpen} onClose={() => setLapseOpen(false)} />
      <ThoughtRecordSheet open={thoughtOpen} onClose={() => setThoughtOpen(false)} />
      <RecoverySettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Screen>
  )
}
