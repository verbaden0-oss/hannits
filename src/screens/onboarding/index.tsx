import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CatalogItem } from '../../db/types'
import { ru } from '../../content/ru'
import { Check } from 'lucide-react'
import { Button, Card, Icon, Sheet, SignaturePad, Toggle, Wizard } from '../../design/components'
import { AccountForm } from '../shell/AccountForm'
import { haptic } from '../../design/haptics'
import { useHabitStore } from '../../state/habits'
import { enableNotifications } from '../../state/reminders'
import { useProfileStore } from '../../state/profile'
import { useUiStore } from '../../state/ui'
import { CatalogPicker } from '../builder-habit/CatalogPicker'
import { categoryColor } from '../../state/catalog'

const TOTAL = 4
const DEFAULT_TIME = '08:00'

/** Первый запуск: кем хочу стать → первая привычка → время напоминания → контракт. */
export function OnboardingScreen() {
  const navigate = useNavigate()
  const addCustom = useHabitStore((s) => s.addCustom)
  const updateProfile = useProfileStore((s) => s.update)
  const toast = useUiStore((s) => s.toast)

  const [step, setStep] = useState(1)
  const [name, setName] = useState('')
  const [identity, setIdentity] = useState('')
  const [habit, setHabit] = useState<CatalogItem | null>(null)
  const [remind, setRemind] = useState(true)
  const [time, setTime] = useState(DEFAULT_TIME)
  const [signature, setSignature] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const onboarded = useProfileStore((s) => s.profile.onboarded)

  // Вошёл в существующий аккаунт — профиль пришёл с сервера, онбординг уже пройден.
  useEffect(() => {
    if (onboarded) navigate('/today', { replace: true, state: { dir: 'back' } })
  }, [onboarded, navigate])

  const finish = async () => {
    if (!habit || !signature || saving) return
    setSaving(true)
    try {
      // Касание «Подписать» — жест пользователя: тут можно спросить разрешение на уведомления.
      if (remind) void enableNotifications()
      const reminder = remind ? time : null
      await addCustom({
        catalogId: habit.id,
        title: habit.title,
        mini: habit.mini,
        full: habit.full,
        progression: habit.progression,
        level: 0,
        days: [1, 2, 3, 4, 5, 6, 7],
        time: reminder,
        icon: habit.icon,
        color: categoryColor(habit.category),
        anchor: habit.anchors[0] ?? null,
        identity: identity || habit.identity,
        signature,
      })
      await updateProfile({
        name: name.trim(),
        identity: identity || habit.identity,
        onboarded: true,
        settings: { ...useProfileStore.getState().profile.settings, reminderTime: reminder },
      })
      toast(ru.habitBuilder.created)
      navigate('/today', { replace: true, state: { dir: 'back' } })
    } catch {
      toast(ru.common.saveError)
    } finally {
      setSaving(false)
    }
  }

  const back = () => setStep(step - 1)

  if (step === 1) {
    return (
      <Wizard
        step={1}
        total={TOTAL}
        title={ru.onboarding.identityTitle}
        hint={ru.onboarding.identityHint}
        onNext={() => setStep(2)}
        nextDisabled={identity.trim().length === 0}
      >
        <input
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={ru.onboarding.namePlaceholder}
          autoComplete="given-name"
        />
        <ul role="radiogroup" aria-label={ru.onboarding.identityTitle} className="flex flex-col overflow-hidden rounded-card bg-card">
          {ru.onboarding.identities.map((text, i) => {
            const on = identity === text
            return (
              <li key={text} className={i > 0 ? 'row-separator' : ''}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    haptic()
                    setIdentity(text)
                  }}
                  className="touch flex w-full items-center gap-1.5 px-2 py-1 text-left"
                >
                  <span className={['flex-1 text-body', on ? 'font-semibold' : ''].join(' ')}>{text}</span>
                  {on && <Icon icon={Check} className="shrink-0 text-accent" />}
                </button>
              </li>
            )
          })}
        </ul>
        <input
          className="field"
          value={ru.onboarding.identities.some((t) => t === identity) ? '' : identity}
          onChange={(e) => setIdentity(e.target.value)}
          placeholder={ru.onboarding.identityCustom}
        />
        <Button variant="ghost" className="w-full" onClick={() => setLoginOpen(true)}>
          {ru.sync.onboardingLogin}
        </Button>
        <Sheet open={loginOpen} onClose={() => setLoginOpen(false)} label={ru.sync.title}>
          <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
            <h2 className="text-title font-bold">{ru.sync.title}</h2>
            <AccountForm onDone={() => setLoginOpen(false)} />
          </div>
        </Sheet>
      </Wizard>
    )
  }

  if (step === 2) {
    return (
      <Wizard
        step={2}
        total={TOTAL}
        title={ru.onboarding.habitTitle}
        hint={ru.onboarding.habitHint}
        onBack={back}
        onNext={() => setStep(3)}
        nextDisabled={!habit}
      >
        <CatalogPicker selectedId={habit?.id ?? null} onSelect={setHabit} limit={30} />
      </Wizard>
    )
  }

  if (step === 3) {
    return (
      <Wizard
        step={3}
        total={TOTAL}
        title={ru.onboarding.reminderTitle}
        hint={ru.onboarding.reminderHint}
        onBack={back}
        onNext={() => setStep(4)}
      >
        <Card className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-body">{ru.habitBuilder.reminderToggle}</span>
            <Toggle
              checked={remind}
              onChange={(on) => {
                setRemind(on)
                if (on) void enableNotifications()
              }}
              label={ru.habitBuilder.reminderToggle}
            />
          </div>
          {remind && (
            <input
              type="time"
              className="field bg-background text-title font-semibold"
              value={time}
              onChange={(e) => setTime(e.target.value || DEFAULT_TIME)}
              aria-label={ru.habitBuilder.timeLabel}
            />
          )}
        </Card>
        <p className="px-1 text-caption text-label-secondary">{ru.onboarding.reminderNote}</p>
      </Wizard>
    )
  }

  return (
    <Wizard
      step={4}
      total={TOTAL}
      title={ru.onboarding.contractTitle}
      hint={ru.onboarding.contractHint}
      onBack={back}
      onNext={() => void finish()}
      nextLabel={signature ? ru.onboarding.sign : ru.onboarding.signFirst}
      nextDisabled={!signature || saving}
    >
      {habit && (
        <Card padding={3}>
          <p className="text-title font-semibold">
            {ru.onboarding.contractText(identity || habit.identity, habit.mini, habit.anchors[0] ?? null)}
          </p>
          {name.trim() && <p className="mt-1 text-body text-label-secondary">— {name.trim()}</p>}
        </Card>
      )}
      <SignaturePad onChange={setSignature} label={ru.habitBuilder.contractLabel} />
    </Wizard>
  )
}
