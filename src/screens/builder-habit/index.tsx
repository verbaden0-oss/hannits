import { useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronUp, Lightbulb, Loader2, Sparkles } from 'lucide-react'
import type { CatalogItem, Weekday } from '../../db/types'
import type { SuggestedHabitDraft } from '../../db/coach'
import { ru } from '../../content/ru'
import {
  Button,
  Card,
  Chip,
  HABIT_COLORS,
  HabitIcon,
  Icon,
  asHabitColor,
  Segmented,
  SignaturePad,
  Slider,
  Toggle,
  WeekdayPicker,
  Wizard,
  habitColor,
  type HabitColor,
} from '../../design/components'
import { habitGoalSeeds } from '../../engine/creatorSuggestions'
import { useHabitStore } from '../../state/habits'
import { useGoalStore } from '../../state/goals'
import { useCoachAiStore } from '../../state/coachAi'
import { useSyncStore } from '../../state/sync'
import { enableNotifications } from '../../state/reminders'
import { useUiStore } from '../../state/ui'
import { CatalogPicker } from './CatalogPicker'
import { categoryColor } from '../../state/catalog'
import { useGoBack } from '../../design/navigation'

const TOTAL = 5
const DEFAULT_TIME = '08:00'
const ICON_CHOICES = [
  'circle-check',
  'book-open',
  'dumbbell',
  'footprints',
  'droplets',
  'bed',
  'brain',
  'heart',
  'leaf',
  'sun',
  'moon',
  'coffee',
  'music',
  'pen',
  'languages',
  'wallet',
  'smile',
  'sparkles',
  'target',
  'timer',
  'salad',
  'bike',
  'flower',
  'heart-pulse',
]

/** Конструктор привычки: 5 шагов, один вопрос на экран (SPEC). */
export function HabitBuilderScreen() {
  const navigate = useNavigate()
  const location = useLocation()
  const source = (location.state as { source?: string } | null)?.source ?? 'custom'
  const addCustom = useHabitStore((s) => s.addCustom)
  const goals = useGoalStore((s) => s.goals)
  const toast = useUiStore((s) => s.toast)

  const goalSeeds = useMemo(() => habitGoalSeeds(goals), [goals])
  const [step, setStep] = useState(1)
  const [item, setItem] = useState<CatalogItem | null>(null)
  const [title, setTitle] = useState('')
  const [custom, setCustom] = useState(source === 'custom')
  const [mini, setMini] = useState('')
  const [full, setFull] = useState('')
  const [level, setLevel] = useState(0)
  const [anchor, setAnchor] = useState<string | null>(null)
  const [customAnchor, setCustomAnchor] = useState('')
  const [allowance, setAllowance] = useState('')
  const [days, setDays] = useState<Weekday[]>([1, 2, 3, 4, 5, 6, 7])
  const [scheduleWeekly, setScheduleWeekly] = useState(false)
  const [weeklyTimes, setWeeklyTimes] = useState(3)
  const [counterOn, setCounterOn] = useState(false)
  const [targetCount, setTargetCount] = useState(8)
  const [unit, setUnit] = useState('')
  const [remind, setRemind] = useState(false)
  const [time, setTime] = useState(DEFAULT_TIME)
  const [place, setPlace] = useState('')
  const [fallback, setFallback] = useState('')
  const [icon, setIcon] = useState('circle-check')
  const [color, setColor] = useState<HabitColor>('blue')
  const [moreOpen, setMoreOpen] = useState(false)
  const [iconsOpen, setIconsOpen] = useState(false)
  const [identity, setIdentity] = useState('')
  const [signature, setSignature] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [suggestions, setSuggestions] = useState<SuggestedHabitDraft[]>([])

  const aiEnabled = useCoachAiStore((s) => Boolean(s.settings?.enabled))
  const suggestHabits = useCoachAiStore((s) => s.suggestHabits)
  const syncToken = useSyncStore((s) => s.session?.token ?? null)

  const handleSuggestHabits = async () => {
    const goalText = title.trim()
    if (goalText.length < 3) {
      toast(ru.coachAi.suggestHabits.needTitle)
      return
    }
    if (!syncToken || suggesting) return
    setSuggesting(true)
    try {
      const res = await suggestHabits(goalText, syncToken)
      if (res && !res.crisis && res.habits.length > 0) {
        setSuggestions(res.habits)
      } else {
        toast(ru.coachAi.suggestHabits.error)
      }
    } catch {
      toast(ru.coachAi.suggestHabits.error)
    } finally {
      setSuggesting(false)
    }
  }

  const applySuggestion = (draft: SuggestedHabitDraft) => {
    setItem(null)
    setCustom(true)
    setTitle(draft.title)
    setMini(draft.mini)
    setFull(draft.full)
    setAnchor(null)
    setCustomAnchor(draft.anchor)
    setFallback(draft.fallback)
    setTime(draft.time)
    setRemind(true)
    setSuggestions([])
    setStep(2)
  }

  const pick = (next: CatalogItem) => {
    setItem(next)
    setCustom(false)
    setTitle(next.title)
    setMini(next.mini)
    setFull(next.full)
    setLevel(0)
    setIcon(next.icon)
    setColor(asHabitColor(categoryColor(next.category)))
    setIdentity(next.identity)
    setAnchor(next.anchors[0] ?? null)
    setCustomAnchor('')
  }

  const startCustom = (text: string) => {
    setItem(null)
    setCustom(true)
    setTitle(text)
    setMini('')
    setFull('')
    setIcon('circle-check')
    setIdentity('')
    setAnchor(null)
    setCustomAnchor('')
  }

  // Мини-версия и цель своей привычки подставляются из названия, пока пользователь их не правил:
  // вернулся и переименовал — подстановка обновится, свои правки — останутся.
  const autoFor = useRef<string | null>(null)
  const fromStep1 = () => {
    if (!item) {
      const t = title.trim()
      const prev = autoFor.current
      if (!mini.trim() || (prev !== null && mini === ru.habitBuilder.miniAuto(prev))) setMini(ru.habitBuilder.miniAuto(t))
      if (!full.trim() || (prev !== null && full === prev)) setFull(t)
      autoFor.current = t
    }
    setStep(2)
  }

  const progression = item ? item.progression : [mini, full]
  const goBack = useGoBack('/today')
  const back = () => (step === 1 ? goBack() : setStep(step - 1))

  const create = async () => {
    if (saving) return
    setSaving(true)
    try {
      await addCustom({
        catalogId: item?.id ?? null,
        title: title.trim(),
        mini: mini.trim(),
        full: full.trim(),
        progression: item ? item.progression : undefined,
        level: item ? level : 0,
        days,
        time: remind ? time : null,
        icon,
        color,
        anchor,
        identity: identity.trim() || null,
        place: place.trim() || null,
        fallback: fallback.trim() || null,
        allowance: allowance.trim() || null,
        weeklyTarget: scheduleWeekly && weeklyTimes >= 1 ? Math.round(weeklyTimes) : null,
        targetCount: counterOn && targetCount >= 2 ? Math.round(targetCount) : null,
        unit: counterOn ? unit.trim() || null : null,
        signature,
      })
      toast(ru.habitBuilder.created)
      navigate('/today', { replace: true, state: { dir: 'back' } })
    } catch {
      toast(ru.common.saveError)
      setSaving(false)
    }
  }

  if (step === 1) {
    return (
      <Wizard
        step={1}
        total={TOTAL}
        title={ru.habitBuilder.whatTitle}
        hint={ru.habitBuilder.whatHint}
        onBack={back} onCancel={goBack}
        onNext={fromStep1}
        nextDisabled={title.trim().length === 0}
      >
        {custom && (
          <div className="flex flex-col gap-1">
            <label className="flex flex-col gap-0.5">
              <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.customLabel}</span>
              <input
                className="field"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={ru.habitBuilder.whatPlaceholder}
                enterKeyHint="next"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && title.trim()) fromStep1()
                }}
              />
            </label>
            {aiEnabled && syncToken && (
              <Button variant="secondary" onClick={() => void handleSuggestHabits()} disabled={suggesting}>
                <Icon icon={suggesting ? Loader2 : Sparkles} size={16} />
                <span>{suggesting ? ru.coachAi.suggestHabits.loading : ru.coachAi.suggestHabits.button}</span>
              </Button>
            )}
            {suggestions.length > 0 && (
              <div className="flex flex-col gap-1 pt-0.5">
                <p className="px-1 text-caption font-semibold text-label-secondary">{ru.coachAi.suggestHabits.title}</p>
                {suggestions.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => applySuggestion(s)}
                    className="touch surface flex flex-col items-start gap-0.5 rounded-card p-1.5 text-left transition-transform active:scale-[0.99]"
                  >
                    <span className="text-body font-semibold text-label">{s.title}</span>
                    <span className="text-caption text-label-secondary">
                      {ru.coachAi.suggestHabits.miniLabel}: {s.mini} · {ru.coachAi.suggestHabits.anchorLabel}: {s.anchor}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {item && (
          <p className="px-1 text-caption text-label-secondary">
            {ru.habitBuilder.selected}: <span className="font-semibold text-label">{item.title}</span>
          </p>
        )}
        <CatalogPicker
          selectedId={item?.id ?? null}
          onSelect={pick}
          onCustom={custom ? undefined : startCustom}
          searchLabel={custom ? ru.habitBuilder.searchInBase : undefined}
          goalSeeds={goalSeeds}
          onGoalSeed={startCustom}
        />
      </Wizard>
    )
  }

  if (step === 2) {
    return (
      <Wizard
        step={2}
        total={TOTAL}
        title={ru.habitBuilder.miniTitle}
        hint={ru.habitBuilder.miniHint}
        info={ru.habitBuilder.miniInfo}
        onBack={back} onCancel={goBack}
        onNext={() => setStep(3)}
        nextDisabled={mini.trim().length === 0 || full.trim().length === 0}
      >
        {item ? (
          <Card padding={3} className="flex flex-col gap-2">
            <p className="text-center text-title font-bold" style={{ color: habitColor(color) }}>
              {progression[level]}
            </p>
            <Slider
              label={ru.habitBuilder.levelStart}
              min={0}
              max={progression.length - 1}
              value={level}
              onChange={setLevel}
              minLabel={ru.habitBuilder.levelMini}
              maxLabel={ru.habitBuilder.levelGoal}
            />
            <div className="flex flex-col gap-0.5 text-caption text-label-secondary">
              <span>
                {ru.habitBuilder.miniLabel}: {item.mini}
              </span>
              <span>
                {ru.habitBuilder.fullLabel}: {item.full}
              </span>
            </div>
          </Card>
        ) : (
          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-0.5">
              <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.miniLabel}</span>
              <input className="field" value={mini} onChange={(e) => setMini(e.target.value)} placeholder={ru.habitBuilder.miniPlaceholder} />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.fullLabel}</span>
              <input className="field" value={full} onChange={(e) => setFull(e.target.value)} placeholder={ru.habitBuilder.fullPlaceholder} />
            </label>
          </div>
        )}
        {item && item.tips.length > 0 && (
          <ul className="flex flex-col gap-0.5 px-1 text-caption text-label-secondary">
            {item.tips.map((tip) => (
              <li key={tip} className="flex items-start gap-1"><Icon icon={Lightbulb} size={16} className="mt-px shrink-0 text-warning" />{tip}</li>
            ))}
          </ul>
        )}
      </Wizard>
    )
  }

  if (step === 3) {
    const anchors = [...new Set([...(item?.anchors ?? []), ...ru.habitBuilder.anchors])]
    return (
      <Wizard
        step={3}
        total={TOTAL}
        title={ru.habitBuilder.anchorTitle}
        hint={ru.habitBuilder.anchorHint}
        info={ru.habitBuilder.anchorInfo}
        onBack={back} onCancel={goBack}
        onNext={() => setStep(4)}
      >
        <div className="flex flex-wrap gap-1">
          {anchors.map((a) => (
            <Chip
              key={a}
              selected={anchor === a && customAnchor === ''}
              onClick={() => {
                setCustomAnchor('')
                setAnchor(anchor === a ? null : a)
              }}
              className="text-caption"
            >
              {a}
            </Chip>
          ))}
        </div>
        <input
          className="field"
          value={customAnchor}
          onChange={(e) => {
            // Своё поле живёт отдельно: совпадение текста с чипом не стирает набранное.
            setCustomAnchor(e.target.value)
            setAnchor(e.target.value.trim() || null)
          }}
          placeholder={ru.habitBuilder.anchorCustom}
        />
        <label className="flex flex-col gap-0.5">
          <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.allowanceLabel}</span>
          <input
            className="field"
            value={allowance}
            onChange={(e) => setAllowance(e.target.value)}
            placeholder={ru.habitBuilder.allowancePlaceholder}
          />
        </label>
      </Wizard>
    )
  }

  if (step === 4) {
    return (
      <Wizard
        step={4}
        total={TOTAL}
        title={ru.habitBuilder.whenTitle}
        hint={ru.habitBuilder.whenHint}
        info={ru.habitBuilder.whenInfo}
        onBack={back} onCancel={goBack}
        onNext={() => setStep(5)}
        nextDisabled={!scheduleWeekly && days.length === 0}
      >
        <Segmented<'days' | 'weekly'>
          label={ru.habitBuilder.scheduleLabel}
          value={scheduleWeekly ? 'weekly' : 'days'}
          onChange={(v) => setScheduleWeekly(v === 'weekly')}
          options={[
            { value: 'days', label: ru.habitBuilder.scheduleDays },
            { value: 'weekly', label: ru.habitBuilder.scheduleWeekly },
          ]}
        />
        {scheduleWeekly ? (
          <label className="flex flex-col gap-0.5">
            <span className="px-1 text-caption text-label-secondary">{ru.today.weeklyTimesLabel}</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={7}
              className="field"
              value={weeklyTimes}
              onChange={(e) => setWeeklyTimes(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
              aria-label={ru.today.weeklyTimesLabel}
            />
          </label>
        ) : (
          <WeekdayPicker value={days} onChange={setDays} />
        )}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          className="touch flex items-center gap-1 self-start text-body font-medium text-accent"
        >
          <Icon icon={moreOpen ? ChevronUp : ChevronDown} size={18} />
          {moreOpen ? ru.habitBuilder.less : ru.habitBuilder.more}
        </button>

        {moreOpen && (
          <>
            <Card className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-body">{ru.today.counterToggle}</span>
                <Toggle checked={counterOn} onChange={setCounterOn} label={ru.today.counterToggle} />
              </div>
              {counterOn && (
                <div className="flex gap-1">
                  <label className="flex flex-1 flex-col gap-0.5">
                    <span className="px-1 text-caption text-label-secondary">{ru.today.counterTargetLabel}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={2}
                      max={99}
                      className="field bg-background"
                      value={targetCount}
                      onChange={(e) => setTargetCount(Math.max(2, Math.min(99, Number(e.target.value) || 2)))}
                      aria-label={ru.today.counterTargetLabel}
                    />
                  </label>
                  <label className="flex flex-1 flex-col gap-0.5">
                    <span className="px-1 text-caption text-label-secondary">{ru.today.counterUnitLabel}</span>
                    <input className="field bg-background" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={ru.today.counterUnitPlaceholder} />
                  </label>
                </div>
              )}
            </Card>
            <Card className="flex flex-col gap-1">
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
                  className="field bg-background"
                  value={time}
                  onChange={(e) => setTime(e.target.value || DEFAULT_TIME)}
                  aria-label={ru.habitBuilder.timeLabel}
                />
              )}
            </Card>
            <label className="flex flex-col gap-0.5">
              <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.placeLabel}</span>
              <input className="field" value={place} onChange={(e) => setPlace(e.target.value)} placeholder={ru.habitBuilder.placePlaceholder} />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.fallbackLabel}</span>
              <input
                className="field"
                value={fallback}
                onChange={(e) => setFallback(e.target.value)}
                placeholder={ru.habitBuilder.fallbackPlaceholder}
              />
            </label>
          </>
        )}
      </Wizard>
    )
  }

  const icons = [...new Set([icon, ...ICON_CHOICES])]
  return (
    <Wizard
      step={5}
      total={TOTAL}
      title={ru.habitBuilder.lookTitle}
      hint={ru.habitBuilder.lookHint}
      onBack={back} onCancel={goBack}
      onNext={() => void create()}
      nextLabel={ru.habitBuilder.create}
      nextDisabled={!signature || saving}
    >
      <div className="flex items-center gap-2">
        <HabitIcon name={icon} color={color} size={56} />
        <div className="flex flex-col">
          <span className="text-title font-bold">{title}</span>
          <span className="text-caption text-label-secondary">{progression[item ? level : 0]}</span>
        </div>
      </div>

      <section className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-1 px-1">
          <span className="text-caption text-label-secondary">{ru.habitBuilder.iconLabel}</span>
          <button type="button" onClick={() => setIconsOpen((v) => !v)} aria-expanded={iconsOpen} className="touch text-caption font-medium text-accent">
            {iconsOpen ? ru.habitBuilder.less : ru.habitBuilder.changeIcon}
          </button>
        </div>
        {iconsOpen && (
          <div className="grid grid-cols-6 gap-1">
            {icons.slice(0, 24).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={icon === name}
                onClick={() => setIcon(name)}
                className={['touch flex items-center justify-center rounded-button', icon === name ? 'bg-card ring-2 ring-accent' : ''].join(' ')}
              >
                <HabitIcon name={name} color={icon === name ? color : 'blue'} size={36} />
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-1">
        <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.colorLabel}</span>
        <div className="flex justify-between">
          {HABIT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={ru.colors[c]}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className="touch flex items-center justify-center"
            >
              <span
                className={['size-[var(--stride-swatch)] rounded-full', color === c ? 'ring-2 ring-offset-2 ring-offset-background' : ''].join(' ')}
                style={{ backgroundColor: habitColor(c), ['--tw-ring-color' as string]: habitColor(c) }}
              />
            </button>
          ))}
        </div>
      </section>

      <label className="flex flex-col gap-0.5">
        <span className="px-1 text-caption text-label-secondary">{ru.habitBuilder.identityLabel}</span>
        <input className="field" value={identity} onChange={(e) => setIdentity(e.target.value)} placeholder={ru.onboarding.identityCustom} />
      </label>

      <Card padding={2}>
        <p className="text-body font-medium">
          {ru.onboarding.contractText(identity.trim() || null, progression[item ? level : 0] ?? mini, anchor)}
        </p>
      </Card>
      <SignaturePad onChange={setSignature} label={ru.habitBuilder.contractLabel} />
    </Wizard>
  )
}
