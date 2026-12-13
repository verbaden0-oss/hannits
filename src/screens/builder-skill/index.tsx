import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Circle, TriangleAlert } from 'lucide-react'
import type { SkillKind, Weekday } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Card, Icon, Segmented, Slider, WeekdayPicker, Wizard } from '../../design/components'
import { burnoutRisk, checkGoal } from '../../engine/goal'
import { planWeeks } from '../../engine/plan'
import { activeCreatorGoals } from '../../engine/creatorSuggestions'
import { useGoalStore } from '../../state/goals'
import { previewPlan, useSkillStore } from '../../state/skills'
import { useUiStore } from '../../state/ui'
import { useGoBack } from '../../design/navigation'

const TOTAL = 5
type Kind = SkillKind | 'habit'

function CheckLine({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={['flex items-center gap-1 text-body', ok ? 'text-label' : 'text-label-secondary'].join(' ')}>
      <Icon icon={ok ? CheckCircle2 : Circle} size={20} className={ok ? 'text-ring-green-label' : ''} />
      {label}
    </li>
  )
}

/** Конструктор навыка или хобби: 5 шагов, план собирается автоматически. */
export function SkillBuilderScreen() {
  const navigate = useNavigate()
  const create = useSkillStore((s) => s.create)
  const goals = useGoalStore((s) => s.goals)
  const toast = useUiStore((s) => s.toast)

  const [step, setStep] = useState(1)
  const [kind, setKind] = useState<Kind>('skill')
  const [title, setTitle] = useState('')
  const [level, setLevel] = useState(1)
  const [minutes, setMinutes] = useState(30)
  const [days, setDays] = useState<Weekday[]>([1, 3, 5])
  const [stageWeeks, setStageWeeks] = useState(3)
  const [goal, setGoal] = useState('')
  const [saving, setSaving] = useState(false)
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null)

  const activeGoals = useMemo(() => activeCreatorGoals(goals), [goals])
  const selectedGoal = activeGoals.find((item) => item.id === selectedGoalId)
  const realKind: SkillKind = kind === 'hobby' ? 'hobby' : 'skill'
  const stages = useMemo(
    () => previewPlan({ kind: realKind, startLevel: level, minutesPerSession: minutes, days, stageWeeks }),
    [realKind, level, minutes, days, stageWeeks],
  )
  const totalWeeks = planWeeks(stages)
  const checks = checkGoal(goal)
  const goBack = useGoBack('/plan?tab=skills')
  const back = () => (step === 1 ? goBack() : setStep(step - 1))

  const submit = async () => {
    if (saving) return
    setSaving(true)
    try {
      const id = await create({
        kind: realKind,
        title: title.trim(),
        goal: goal.trim(),
        startLevel: level,
        minutesPerSession: minutes,
        days,
        stageWeeks,
      })
      toast(ru.skillBuilder.created)
      navigate(`/skill/${id}`, { replace: true })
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
        title={ru.skillBuilder.kindTitle}
        hint={ru.skillBuilder.kindHint}
        info={ru.skillBuilder.kindInfo}
        onBack={back} onCancel={goBack}
        onNext={() => setStep(2)}
        nextDisabled={kind === 'habit' || title.trim().length === 0}
      >
        <Segmented
          label={ru.skillBuilder.kindTitle}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'skill', label: ru.skillBuilder.kinds.skill },
            { value: 'hobby', label: ru.skillBuilder.kinds.hobby },
            { value: 'habit', label: ru.skillBuilder.kinds.habit },
          ]}
        />
        {kind !== 'habit' && activeGoals.length > 0 && (
          <Card className="flex flex-col gap-1">
            <div>
              <p className="text-body font-semibold">{ru.skillBuilder.goalStartsTitle}</p>
              <p className="text-caption text-label-secondary">{ru.skillBuilder.goalStartsHint}</p>
            </div>
            <div className="flex flex-col gap-0.5">
              {activeGoals.slice(0, 3).map((item) => {
                const selected = selectedGoalId === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedGoalId(item.id)
                      setTitle(item.title)
                    }}
                    aria-pressed={selected}
                    className={[
                      'touch flex min-h-[var(--stride-touch)] items-center gap-1 rounded-card border px-1.5 py-1 text-left',
                      selected ? 'border-accent bg-accent/10' : 'border-separator bg-background',
                    ].join(' ')}
                  >
                    <Icon icon={selected ? CheckCircle2 : Circle} size={18} className={selected ? 'text-accent' : 'text-label-secondary'} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-body font-medium">{item.title}</span>
                      {item.why && <span className="text-caption text-label-secondary">{item.why}</span>}
                    </span>
                  </button>
                )
              })}
            </div>
            {selectedGoal && <p className="text-caption text-label-secondary">{ru.skillBuilder.goalSeedReason(selectedGoal.title)}</p>}
          </Card>
        )}
        {kind !== 'habit' && activeGoals.length === 0 && (
          <p className="px-1 text-caption text-label-secondary">{ru.skillBuilder.noActiveGoals}</p>
        )}
        {kind === 'habit' ? (
          <Card className="flex flex-col items-start gap-1.5">
            <p className="text-body text-label-secondary">{ru.skillBuilder.habitRedirect}</p>
            <Button onClick={() => navigate('/habit/new', { replace: true, state: { source: 'custom' } })}>
              {ru.skillBuilder.habitGo}
            </Button>
          </Card>
        ) : (
          <input
            className="field text-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={ru.skillBuilder.titlePlaceholder}
          />
        )}
      </Wizard>
    )
  }

  if (step === 2) {
    return (
      <Wizard
        step={2}
        total={TOTAL}
        title={ru.skillBuilder.levelTitle}
        hint={ru.skillBuilder.levelHint}
        onBack={back} onCancel={goBack}
        onNext={() => setStep(3)}
      >
        <Card padding={3} className="flex flex-col gap-2">
          <p className="text-center text-title font-bold text-accent">{ru.skillBuilder.levels[level - 1]}</p>
          <Slider
            label={ru.skillBuilder.levelTitle}
            min={1}
            max={5}
            value={level}
            onChange={setLevel}
            minLabel={ru.skillBuilder.levels[0]}
            maxLabel={ru.skillBuilder.levels[4]}
          />
          <p className="text-caption text-label-secondary">
            {ru.skills.stageOf(level, 5)}: {stages[0] ? ru.stages[stages[0].key] : ''}
          </p>
        </Card>
      </Wizard>
    )
  }

  if (step === 3) {
    const perWeek = minutes * days.length
    return (
      <Wizard
        step={3}
        total={TOTAL}
        title={ru.skillBuilder.timeTitle}
        hint={ru.skillBuilder.timeHint}
        onBack={back} onCancel={goBack}
        onNext={() => setStep(4)}
        nextDisabled={days.length === 0}
      >
        <Card className="flex flex-col gap-2">
          <Slider
            label={ru.skillBuilder.sessionLength}
            min={10}
            max={120}
            step={5}
            value={minutes}
            onChange={setMinutes}
            valueText={ru.common.minutes(minutes)}
          />
          {realKind === 'skill' && (
            <Slider
              label={ru.skillBuilder.stageLength}
              min={2}
              max={4}
              value={stageWeeks}
              onChange={setStageWeeks}
              valueText={ru.common.weeks(stageWeeks)}
            />
          )}
        </Card>
        <WeekdayPicker value={days} onChange={setDays} />
        <Card className="flex flex-col gap-0.5">
          <p className="text-body font-semibold">{days.length > 0 ? ru.skillBuilder.perWeek(perWeek) : ru.skillBuilder.noDays}</p>
          {stages[0] && <p className="text-caption text-label-secondary">{ru.skillBuilder.firstStageNote(stages[0].minutes)}</p>}
          {burnoutRisk(minutes, days.length) && (
            <p className="mt-0.5 flex items-start gap-1 text-caption text-warning">
              <Icon icon={TriangleAlert} size={16} className="mt-px shrink-0" />
              {ru.skillBuilder.burnout}
            </p>
          )}
        </Card>
      </Wizard>
    )
  }

  if (step === 4) {
    const strict = realKind === 'skill'
    return (
      <Wizard
        step={4}
        total={TOTAL}
        title={ru.skillBuilder.goalTitle}
        hint={ru.skillBuilder.goalHint}
        onBack={back} onCancel={goBack}
        onNext={() => setStep(5)}
        nextDisabled={goal.trim().length === 0 || (strict && !checks.action)}
      >
        <Card className="flex flex-col gap-1">
          <span className="text-body font-semibold">{ru.skillBuilder.goalLead(totalWeeks)}</span>
          <textarea
            className="field min-h-[var(--stride-textarea-min)] resize-none bg-background"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder={ru.skillBuilder.goalPlaceholder}
          />
        </Card>
        <ul className="flex flex-col gap-1 px-1">
          <CheckLine ok={checks.action} label={ru.skillBuilder.checkAction} />
          <CheckLine ok={checks.measure} label={ru.skillBuilder.checkMeasure} />
          <CheckLine ok={checks.detail} label={ru.skillBuilder.checkDetail} />
        </ul>
        {!strict && <p className="px-1 text-caption text-label-secondary">{ru.skillBuilder.hobbyGoalNote}</p>}
      </Wizard>
    )
  }

  return (
    <Wizard
      step={5}
      total={TOTAL}
      title={ru.skillBuilder.planTitle}
      hint={ru.skillBuilder.planHint}
      onBack={back} onCancel={goBack}
      onNext={() => void submit()}
      nextLabel={ru.skillBuilder.create}
      nextDisabled={saving}
    >
      <Card padding={2} className="flex flex-col gap-0.5">
        <span className="text-title font-bold">{title}</span>
        <span className="text-caption text-label-secondary">
          {ru.skillBuilder.goalLead(totalWeeks)} {goal}
        </span>
      </Card>
      <ol className="flex flex-col">
        {stages.map((stage, i) => (
          <li key={stage.key} className="flex gap-2">
            <div className="flex flex-col items-center">
              <span
                className={[
                  'flex size-[var(--stride-step-dot)] shrink-0 items-center justify-center rounded-full text-caption font-bold',
                  i === 0 ? 'bg-accent text-on-accent' : 'bg-fill text-label-secondary',
                ].join(' ')}
              >
                {i + 1}
              </span>
              {i < stages.length - 1 && <span className="w-[var(--stride-step-line)] flex-1 bg-fill" />}
            </div>
            <div className="flex flex-col pb-2">
              <span className="text-body font-semibold">{ru.stages[stage.key]}</span>
              <span className="text-caption text-label-secondary">
                {ru.skillBuilder.planStage(stage.weeks, stage.minutes, stage.targetSessions)}
              </span>
            </div>
          </li>
        ))}
      </ol>
      <p className="px-1 text-caption text-label-secondary">
        {realKind === 'skill' ? ru.skillBuilder.planRule : ru.skillBuilder.planRuleHobby}
      </p>
    </Wizard>
  )
}
