import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, ChevronLeft, GraduationCap, ListTodo, PenLine, Target } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, EntityTile, Icon, Segmented, Sheet } from '../../design/components'
import { OPEN_ADD_EVENT, type AddSheetOptions } from '../../design/navigation'
import { TaskForm } from '../plan/TaskSheet'
import { GoalForm } from '../plan/GoalSheet'

type HubStep = 'menu' | 'task' | 'goal'

interface AddOptionProps {
  icon: LucideIcon
  tone: string
  color: string
  title: string
  hint: string
  wide?: boolean
  onClick: () => void
}

function AddOption({ icon, tone, color, title, hint, wide = false, onClick }: AddOptionProps) {
  return (
    <EntityTile
      flipped={false}
      wide={wide}
      color={color}
      label={`${title}. ${hint}`}
      onPress={onClick}
      leading={
        <span className={['flex size-[var(--stride-list-icon)] items-center justify-center rounded-full', tone].join(' ')}>
          <Icon icon={icon} size={20} />
        </span>
      }
      title={title}
      meta={<span className="line-clamp-2">{hint}</span>}
    />
  )
}

/**
 * Общая шторка создания «+»: работает с любой вкладки.
 * Меню 5 типов ↔ встроенные формы Задачи/Цели с кнопкой «Назад» и мгновенным переключением.
 * Сброс состояния — только в onExitComplete, чтобы UI не прыгал во время закрытия.
 */
export function CreateHubSheet() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<HubStep>('menu')
  const [options, setOptions] = useState<AddSheetOptions>({})
  const [sessionKey, setSessionKey] = useState(0)
  const [canSave, setCanSave] = useState(false)

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<AddSheetOptions>).detail ?? {}
      setOptions(detail)
      setStep(detail.create ?? 'menu')
      setCanSave(false)
      setSessionKey((k) => k + 1)
      setOpen(true)
    }
    window.addEventListener(OPEN_ADD_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_ADD_EVENT, onOpen)
  }, [])

  const close = useCallback(() => setOpen(false), [])

  const handleExitComplete = useCallback(() => {
    setStep('menu')
    setOptions({})
    setCanSave(false)
  }, [])

  const go = (path: string, state?: unknown) => {
    setOpen(false)
    navigate(path, { state })
  }

  const formId = step === 'task' ? 'stride-hub-task-form' : 'stride-hub-goal-form'
  const label = step === 'menu' ? ru.add.sheetTitle : step === 'task' ? ru.plan.task.newTitle : ru.plan.goal.newTitle

  const footer =
    step === 'menu' ? undefined : (
      <Button type="submit" form={formId} disabled={!canSave}>
        {step === 'task' ? ru.plan.task.save : ru.plan.goal.save}
      </Button>
    )

  return (
    <Sheet open={open} onClose={close} onExitComplete={handleExitComplete} label={label} footer={footer}>
      {step === 'menu' && (
        <div className="px-2 pb-3 pt-1">
          <h2 className="text-title font-bold">{ru.add.sheetTitle}</h2>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <AddOption
              icon={ListTodo}
              tone="bg-accent/15 text-accent"
              color="var(--color-accent)"
              title={ru.add.task}
              hint={ru.add.taskHint}
              onClick={() => {
                setCanSave(false)
                setStep('task')
              }}
            />
            <AddOption
              icon={Target}
              tone="bg-warning/15 text-warning"
              color="var(--color-warning)"
              title={ru.add.goal}
              hint={ru.add.goalHint}
              onClick={() => {
                setCanSave(false)
                setStep('goal')
              }}
            />
            <AddOption
              icon={BookOpen}
              tone="bg-ring-red/15 text-ring-red-label"
              color="var(--color-ring-red)"
              title={ru.add.fromCatalog}
              hint={ru.add.fromCatalogHint}
              onClick={() => go('/habit/new', { source: 'catalog' })}
            />
            <AddOption
              icon={PenLine}
              tone="bg-ring-blue/15 text-ring-blue-label"
              color="var(--color-ring-blue)"
              title={ru.add.custom}
              hint={ru.add.customHint}
              onClick={() => go('/habit/new', { source: 'custom' })}
            />
            <AddOption
              icon={GraduationCap}
              tone="bg-ring-green/15 text-ring-green-label"
              color="var(--color-ring-green)"
              title={ru.add.skill}
              hint={ru.add.skillHint}
              wide
              onClick={() => go('/skill/new')}
            />
          </div>
        </div>
      )}

      {step !== 'menu' && (
        <div className="flex flex-col gap-1.5 px-2 pb-2 pt-1">
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => {
                setCanSave(false)
                setStep('menu')
              }}
              className="touch -ml-1 flex items-center gap-0.5 pr-1 text-body font-medium text-accent"
            >
              <Icon icon={ChevronLeft} size={20} />
              <span>{ru.screens.back}</span>
            </button>
            <h2 className="truncate text-title font-bold">{label}</h2>
            <span className="w-6 shrink-0" aria-hidden="true" />
          </div>

          <Segmented<'task' | 'goal'>
            label={ru.add.switchLabel}
            value={step}
            onChange={(next) => {
              setCanSave(false)
              setStep(next)
            }}
            options={[
              { value: 'task', label: ru.add.task },
              { value: 'goal', label: ru.add.goal },
            ]}
          />

          {step === 'task' ? (
            <TaskForm
              key={`task-${sessionKey}`}
              formId={formId}
              active={open}
              task={null}
              defaultDate={options.date}
              onDone={close}
              onCanSaveChange={setCanSave}
              hideTitle
            />
          ) : (
            <GoalForm
              key={`goal-${sessionKey}`}
              formId={formId}
              active={open}
              goal={null}
              onDone={close}
              onCanSaveChange={setCanSave}
              hideTitle
            />
          )}
        </div>
      )}
    </Sheet>
  )
}
