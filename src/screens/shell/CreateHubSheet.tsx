import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, ChevronLeft, GraduationCap, ListTodo, PenLine, Target } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Icon, Segmented, Sheet } from '../../design/components'
import { OPEN_ADD_EVENT, type AddSheetOptions } from '../../design/navigation'
import { TaskForm } from '../plan/TaskSheet'
import { GoalForm } from '../plan/GoalSheet'

type HubStep = 'menu' | 'task' | 'goal'

function AddOption({ icon, title, hint, onClick }: { icon: LucideIcon; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="touch flex items-center gap-2 rounded-button bg-background px-2 py-1 text-left">
      <Icon icon={icon} className="text-accent" />
      <span className="flex flex-col">
        <span className="text-body font-medium">{title}</span>
        <span className="text-caption text-label-secondary">{hint}</span>
      </span>
    </button>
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
          <div className="mt-2 flex flex-col gap-1">
            <AddOption
              icon={ListTodo}
              title={ru.add.task}
              hint={ru.add.taskHint}
              onClick={() => {
                setCanSave(false)
                setStep('task')
              }}
            />
            <AddOption
              icon={Target}
              title={ru.add.goal}
              hint={ru.add.goalHint}
              onClick={() => {
                setCanSave(false)
                setStep('goal')
              }}
            />
            <AddOption icon={BookOpen} title={ru.add.fromCatalog} hint={ru.add.fromCatalogHint} onClick={() => go('/habit/new', { source: 'catalog' })} />
            <AddOption icon={PenLine} title={ru.add.custom} hint={ru.add.customHint} onClick={() => go('/habit/new', { source: 'custom' })} />
            <AddOption icon={GraduationCap} title={ru.add.skill} hint={ru.add.skillHint} onClick={() => go('/skill/new')} />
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
