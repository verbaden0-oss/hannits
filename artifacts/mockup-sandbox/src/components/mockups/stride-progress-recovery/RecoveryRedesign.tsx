import './_group.css'
import { useState, type FormEvent, type ReactNode } from 'react'
import {
  ChevronDown,
  HeartHandshake,
  ListChecks,
  NotebookPen,
  Plus,
  Settings,
  ShieldCheck,
  Waves,
  X,
  ChevronUp,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatDate, ru } from './_current/ru'
import { recoveryFixture } from './_current/fixtures'
import { Button, Card, Icon, Screen, SectionTitle } from './_current/primitives'

type PracticeKey = 'halt' | 'urge' | 'thought' | 'lapse' | 'safety'
type EntryKind = 'sos' | 'safety' | 'urge' | 'lapse' | 'thought' | 'settings' | 'clear'

const PRACTICES: { key: PracticeKey; icon: LucideIcon }[] = [
  { key: 'safety', icon: ShieldCheck },
  { key: 'halt', icon: HeartHandshake },
  { key: 'urge', icon: Waves },
  { key: 'thought', icon: NotebookPen },
  { key: 'lapse', icon: ListChecks },
]

function SupportChips({ items }: { items: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-x-1.5 gap-y-0.5">
      {items.map((item, index) => (
        <span key={`${item}-${index}`} className="text-caption text-label-secondary">
          {index > 0 ? `· ${item}` : item}
        </span>
      ))}
    </div>
  )
}

function LocalSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-2"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="recovery-dialog-title" className="surface max-h-[88dvh] w-full max-w-[430px] overflow-y-auto rounded-card p-2">
        <div className="mb-1 flex items-center justify-between gap-1">
          <h2 id="recovery-dialog-title" className="min-w-0 text-title font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={ru.common.close} className="touch flex shrink-0 items-center justify-center rounded-full text-label-secondary">
            <Icon icon={X} size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}

export function RecoveryRedesign() {
  const [sheet, setSheet] = useState<EntryKind | null>(null)
  const [toast, setToast] = useState('')
  const [sosStep, setSosStep] = useState(0)
  const [urgeText, setUrgeText] = useState('')
  const [urgeIntensity, setUrgeIntensity] = useState('5')
  const [lapseText, setLapseText] = useState('')
  const [thoughtText, setThoughtText] = useState('')
  const [localUrges, setLocalUrges] = useState(recoveryFixture.urges)
  const [localReviews, setLocalReviews] = useState(recoveryFixture.reviews)
  const [thoughtCount, setThoughtCount] = useState(recoveryFixture.thoughts.length)
  const [clearConfirm, setClearConfirm] = useState(false)
  const [showPlan, setShowPlan] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const view = recoveryFixture
  const plan = view.plan
  const money = view.saved === null ? null : `${view.saved.toLocaleString('ru-RU')} ${plan.currency}`
  const sosSteps = ['Остановиться', 'Подышать', 'Переждать волну', 'Выбрать следующий шаг']

  const showToast = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2400)
  }

  const addPractice = (key: PracticeKey) => {
    showToast(`${ru.plan.recovery.practice[key].title} · ${ru.plan.recovery.practiceAdded}`)
  }

  const openPractice = (key: PracticeKey) => {
    if (key === 'halt' || key === 'safety') setSheet('safety')
    else setSheet(key)
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (sheet === 'urge' && urgeText.trim()) {
      const today = new Date()
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      setLocalUrges((items) => [{ date, urge: urgeText.trim(), intensity: Number(urgeIntensity) }, ...items])
      setUrgeText('')
      setSheet(null)
      showToast('Запись сохранена на этом устройстве')
    } else if (sheet === 'lapse' && lapseText.trim()) {
      const today = new Date()
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      setLocalReviews((items) => [...items, { id: `local-${Date.now()}`, date, whatHappened: lapseText.trim() }])
      setLapseText('')
      setSheet(null)
      showToast('Разбор сохранён на этом устройстве')
    } else if (sheet === 'thought' && thoughtText.trim()) {
      setThoughtCount((count) => count + 1)
      setThoughtText('')
      setSheet(null)
      showToast('Запись сохранена на этом устройстве')
    }
  }

  const clearLocalData = () => {
    setLocalUrges([])
    setLocalReviews([])
    setThoughtCount(0)
    setClearConfirm(false)
    setSheet(null)
    showToast('Локальные записи удалены')
  }

  return (
    <div className="stride-current ambient relative min-h-[100dvh] overflow-hidden">
      <main className="h-full">
        <Screen
          title={ru.plan.recovery.title}
          subtitle={ru.plan.recovery.subtitle}
          back="/today"
          trailing={
            <button type="button" onClick={() => setSheet('settings')} aria-label={ru.plan.recovery.settingsTitle} className="touch flex items-center justify-center text-accent">
              <Icon icon={Settings} size={22} />
            </button>
          }
        >
          <Card padding={2} className="flex flex-col gap-1.5 border border-ring-blue/30">
            <div className="flex items-start gap-1.5">
              <span className="flex size-[var(--stride-badge)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
                <Icon icon={Waves} size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-title font-bold">{ru.plan.recovery.sosTitle}</h2>
                <p className="text-caption text-label-secondary">{ru.plan.recovery.sosHint}</p>
              </div>
            </div>
            <Button onClick={() => { setSosStep(0); setSheet('sos') }}>
              <Icon icon={Waves} size={20} />
              {ru.plan.recovery.sosAction}
            </Button>
          </Card>

          <Card padding={2} className="flex flex-col gap-1">
            <span className="text-caption font-semibold uppercase text-label-secondary">{ru.plan.recovery.cleanTitle}</span>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="text-large-title font-bold tabular-nums">{view.days}</span>
              {money && <span className="text-title font-bold tabular-nums text-ring-green-label">{money}</span>}
            </div>
            <p className="text-caption text-label-secondary">
              {view.best > 0 ? ru.plan.recovery.cleanBest(view.best) : ''}
              {view.best > 0 && plan.startedAt ? ' · ' : ''}
              {plan.startedAt ? ru.plan.recovery.cleanSince(formatDate(plan.startedAt)) : ''}
            </p>
            {money && <p className="text-caption text-label-secondary">{ru.plan.recovery.savedHint}</p>}
          </Card>

          <section className="surface rounded-card p-2">
            <div className="flex min-w-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setShowPlan((value) => !value)}
                aria-expanded={showPlan}
                aria-controls="recovery-support-plan"
                className="touch flex min-h-11 min-w-0 flex-1 items-center justify-between gap-1 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-title font-bold">{ru.plan.recovery.supportPlanTitle}</span>
                  <span className="block break-words text-caption text-label-secondary">{ru.plan.recovery.supportPlanHint}</span>
                </span>
                <Icon icon={ChevronDown} size={18} className="shrink-0 text-accent" />
              </button>
              <button type="button" onClick={() => setSheet('settings')} className="touch shrink-0 px-1 text-caption font-semibold text-accent">
                {ru.plan.recovery.editPlan}
              </button>
            </div>
            {showPlan && <div id="recovery-support-plan" className="mt-1 flex flex-col gap-1.5 border-t border-separator pt-1.5">
              <div>
                <h3 className="text-caption font-semibold">{ru.plan.recovery.valuesTitle}</h3>
                {plan.values.length > 0 ? <SupportChips items={plan.values} /> : <p className="text-caption text-label-secondary">{ru.plan.recovery.valuesHint}</p>}
              </div>
              {[
                [ru.plan.recovery.warningTitle, plan.warningSigns],
                [ru.plan.recovery.triggersTitle, plan.triggers],
                [ru.plan.recovery.barriersTitle, plan.barriers],
              ].map(([label, items]) => (
                <div key={label as string}>
                  <h3 className="text-caption font-semibold">{label as string}</h3>
                  {(items as string[]).length > 0 ? <SupportChips items={items as string[]} /> : <p className="text-caption text-label-secondary">—</p>}
                </div>
              ))}
            </div>}
          </section>

          <section className="flex flex-col gap-1">
            <SectionTitle>{ru.plan.recovery.practicesTitle}</SectionTitle>
            <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.practicesHint}</p>
            <Card padding={1}>
              <ul className="flex flex-col">
                {PRACTICES.map(({ key, icon }, index) => (
                  <li key={key} className={index > 0 ? 'row-separator-icon' : ''}>
                    <div className="flex items-center gap-0.5 p-0.5">
                      <button type="button" onClick={() => openPractice(key)} className="touch flex min-w-0 flex-1 items-center gap-1 text-left">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                          <Icon icon={icon} size={18} />
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="text-body font-semibold">{ru.plan.recovery.practice[key].title}</span>
                          <span className="text-caption text-label-secondary">{ru.plan.recovery.practice[key].hint}</span>
                        </span>
                      </button>
                      <button type="button" onClick={() => addPractice(key)} aria-label={`${ru.plan.recovery.addPractice}: ${ru.plan.recovery.practice[key].title}`} className="touch flex shrink-0 items-center justify-center text-accent">
                        <Icon icon={Plus} size={19} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </section>

          <section className="flex flex-col gap-1">
            <SectionTitle trailing={
              <button type="button" onClick={() => setShowHistory((value) => !value)} aria-expanded={showHistory} aria-controls="recovery-history" className="touch flex min-h-11 items-center gap-1 px-1 text-caption font-semibold text-accent">
                {showHistory ? ru.plan.recovery.historyClose : ru.plan.recovery.historyOpen}
                <Icon icon={showHistory ? ChevronUp : ChevronDown} size={16} />
              </button>
            }>{ru.plan.recovery.historyTitle}</SectionTitle>
            {showHistory && <div id="recovery-history" className="flex flex-col gap-1">
            <details className="surface rounded-card p-2">
              <summary className="touch flex min-h-11 cursor-pointer list-none items-center justify-between gap-1 text-body font-semibold [&::-webkit-details-marker]:hidden">
                <span>{ru.plan.recovery.urgeTitle}</span>
                <Icon icon={ChevronDown} size={18} className="text-label-secondary" />
              </summary>
              {localUrges.length === 0 ? (
                <p className="border-t border-separator pt-1 text-caption text-label-secondary">{ru.plan.recovery.urgeEmpty}</p>
              ) : (
                <div className="flex flex-col gap-1 border-t border-separator pt-1">
                  <p className="text-caption text-label-secondary">
                    {ru.plan.recovery.urgeCount(view.patterns.total)} · {ru.plan.recovery.urgeAverage(String(view.patterns.average).replace('.', ','))}
                  </p>
                  <p className="text-caption text-label-secondary">{ru.plan.recovery.urgeHigh(view.highUrges)}</p>
                  <ul className="flex flex-col">
                    {localUrges.slice(0, 5).map((entry, index) => (
                      <li key={`${entry.date}-${entry.urge}-${index}`} className={['flex flex-wrap items-center gap-x-1 gap-y-0.5 py-1', index > 0 ? 'row-separator-icon' : ''].join(' ')}>
                        <span className="min-w-0 flex-1 break-words text-body">{entry.urge}</span>
                        <span className="text-caption tabular-nums text-label-secondary">{entry.intensity}/10</span>
                        <span className="text-caption text-label-secondary">{formatDate(entry.date)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </details>
            <details className="surface rounded-card p-2">
              <summary className="touch flex min-h-11 cursor-pointer list-none items-center justify-between gap-1 text-body font-semibold [&::-webkit-details-marker]:hidden">
                <span>{ru.plan.recovery.reviewsTitle} · {localReviews.length}</span>
                <Icon icon={ChevronDown} size={18} className="text-label-secondary" />
              </summary>
              <div className="border-t border-separator pt-1">
                {localReviews.length === 0 ? <p className="text-caption text-label-secondary">{ru.plan.recovery.reviewsEmpty}</p> : (
                  <ul className="flex flex-col">
                    {localReviews.slice(-3).reverse().map((review, index) => (
                      <li key={review.id} className={['flex flex-col gap-0.5 py-1', index > 0 ? 'row-separator-icon' : ''].join(' ')}>
                        <span className="text-caption text-label-secondary">{formatDate(review.date)}</span>
                        <span className="break-words text-body">{review.whatHappened}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </details>
            <Card padding={2} className="flex items-center justify-between gap-1">
              <div className="min-w-0">
                <h3 className="text-body font-semibold">{ru.plan.recovery.thoughtsTitle}</h3>
                <p className="text-caption text-label-secondary">{ru.plan.recovery.thoughtCount(thoughtCount)}</p>
              </div>
              <button type="button" onClick={() => setSheet('thought')} className="touch flex shrink-0 items-center gap-0.5 text-body font-semibold text-accent">
                <Icon icon={Plus} size={18} />{ru.plan.recovery.thought.title}
              </button>
            </Card>
            </div>}
          </section>

          <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>
        </Screen>
      </main>

      {toast && <div role="status" className="glass fixed inset-x-3 bottom-3 z-40 rounded-card border border-separator px-2 py-1 text-body font-medium shadow-lg">{toast}</div>}

      {sheet === 'sos' && (
        <LocalSheet title={ru.plan.recovery.sosTitle} onClose={() => setSheet(null)}>
          <p className="text-body text-label-secondary">{ru.plan.recovery.sosHint}</p>
          <div className="my-2 rounded-card bg-ring-blue/10 p-2">
            <p className="text-caption text-label-secondary">{sosStep + 1} / 4</p>
            <p className="mt-0.5 text-title font-semibold">{sosSteps[sosStep]}</p>
          </div>
          <Button className="w-full" onClick={() => sosStep < 3 ? setSosStep((step) => step + 1) : setSheet(null)}>
            {sosStep < 3 ? 'Дальше' : ru.common.close}
          </Button>
        </LocalSheet>
      )}
      {sheet === 'safety' && (
        <LocalSheet title={ru.plan.recovery.safetyOpen} onClose={() => setSheet(null)}>
          <p className="text-body text-label-secondary">{ru.plan.recovery.practice.safety.hint}</p>
          <p className="mt-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>
          <Button variant="secondary" className="mt-2 w-full" onClick={() => setSheet(null)}>{ru.common.close}</Button>
        </LocalSheet>
      )}
      {(sheet === 'urge' || sheet === 'lapse' || sheet === 'thought') && (
        <LocalSheet
          title={sheet === 'urge' ? ru.plan.recovery.urgeTitle : sheet === 'lapse' ? ru.plan.recovery.lapse.title : ru.plan.recovery.thought.title}
          onClose={() => setSheet(null)}
        >
          <p className="text-caption text-label-secondary">
            {sheet === 'urge' ? ru.plan.recovery.practice.urge.hint : sheet === 'lapse' ? ru.plan.recovery.practice.lapse.hint : ru.plan.recovery.practice.thought.hint}
          </p>
          <form onSubmit={submit} className="mt-1.5 flex flex-col gap-1.5">
            <label className="flex flex-col gap-0.5 text-caption font-semibold">
              {sheet === 'urge' ? 'Что происходит сейчас' : sheet === 'lapse' ? 'Что произошло' : 'Мысль'}
              <textarea
                required
                value={sheet === 'urge' ? urgeText : sheet === 'lapse' ? lapseText : thoughtText}
                onChange={(event) => sheet === 'urge' ? setUrgeText(event.target.value) : sheet === 'lapse' ? setLapseText(event.target.value) : setThoughtText(event.target.value)}
                rows={3}
                className="field resize-y rounded-button p-1 text-body font-normal"
              />
            </label>
            {sheet === 'urge' && (
              <label className="flex items-center justify-between gap-1 text-body">
                <span>Сила тяги</span>
                <span className="flex items-center gap-0.5">
                  <input type="range" min="1" max="10" value={urgeIntensity} onChange={(event) => setUrgeIntensity(event.target.value)} aria-label="Сила тяги от 1 до 10" />
                  <span className="w-8 text-right tabular-nums">{urgeIntensity}/10</span>
                </span>
              </label>
            )}
            <Button type="submit" className="w-full">Сохранить</Button>
          </form>
        </LocalSheet>
      )}
      {sheet === 'settings' && (
        <LocalSheet title={ru.plan.recovery.settingsTitle} onClose={() => setSheet(null)}>
          <p className="text-body text-label-secondary">{ru.plan.recovery.valuesHint}</p>
          <Button variant="secondary" className="mt-1.5 w-full" onClick={() => setSheet('safety')}>{ru.plan.recovery.safetyOpen}</Button>
          <Button variant="ghost" className="mt-1 w-full" onClick={() => setSheet('clear')}>Очистить локальные данные</Button>
          <p className="mt-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>
        </LocalSheet>
      )}
      {sheet === 'clear' && (
        <LocalSheet title="Очистить локальные данные?" onClose={() => setSheet('settings')}>
          <p className="text-body text-label-secondary">Будут удалены записи журнала тяги, разборы и счётчик дневника на этом устройстве.</p>
          {clearConfirm ? (
            <div className="mt-2 flex flex-col gap-1">
              <Button className="w-full" onClick={clearLocalData}>Удалить записи</Button>
              <Button variant="secondary" className="w-full" onClick={() => { setClearConfirm(false); setSheet('settings') }}>Отмена</Button>
            </div>
          ) : (
            <Button variant="secondary" className="mt-2 w-full" onClick={() => setClearConfirm(true)}>Продолжить</Button>
          )}
        </LocalSheet>
      )}
    </div>
  )
}
