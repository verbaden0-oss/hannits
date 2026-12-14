import { useState } from 'react'
import { CalendarPlus, Check, Lightbulb, Sparkles, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Chip, Icon } from '../../design/components'
import { isDistortionId, toggleDistortion } from '../../engine/coach/distortions'

export interface ThoughtInsightProps {
  distortions: string[]
  payoff?: string
  counter?: string
  action?: {
    text: string
    minutes: number
  }
  onDistortionsChange?: (distortions: string[]) => void
  onTakeCounter?: (counter: string) => void
  onTakeAction?: (actionText: string, minutes: number) => void
  isCounterTaken?: boolean
  isActionAdded?: boolean
}

/**
 * Карточка результатов разбора мысли с ИИ:
 * - Выявленные когнитивные искажения (чипы с возможностью снять)
 * - Вторичная выгода отмазки
 * - Взвешенная контр-мысль (кнопка переноса в шаг 3)
 * - Микро-действие (кнопка добавления в задачи на сегодня)
 */
export function ThoughtInsight({
  distortions,
  payoff,
  counter,
  action,
  onDistortionsChange,
  onTakeCounter,
  onTakeAction,
  isCounterTaken = false,
  isActionAdded = false,
}: ThoughtInsightProps) {
  const [selectedDistortions, setSelectedDistortions] = useState<string[]>(distortions)

  const handleToggle = (id: string) => {
    const next = toggleDistortion(selectedDistortions, id)
    setSelectedDistortions(next)
    onDistortionsChange?.(next)
  }

  return (
    <Card padding={2} className="flex flex-col gap-1.5 border-accent/20 bg-accent/5">
      <div className="flex items-center gap-1 text-accent">
        <Icon icon={Sparkles} size={18} />
        <h3 className="text-body font-bold text-accent">{ru.coachAi.thought.insightTitle}</h3>
      </div>

      {/* Когнитивные искажения */}
      <div className="flex flex-col gap-0.5">
        <span className="text-caption font-semibold text-label-secondary">
          {ru.coachAi.thought.distortionsTitle}
        </span>
        {selectedDistortions.length > 0 ? (
          <div className="flex flex-wrap gap-0.5">
            {selectedDistortions.map((id) => {
              const info = isDistortionId(id) ? ru.coachAi.distortions[id] : null
              const label = info ? info.name : id
              return (
                <Chip
                  key={id}
                  selected={true}
                  onClick={() => handleToggle(id)}
                  title={info?.hint}
                  className="gap-0.5"
                >
                  <span>{label}</span>
                  <Icon icon={X} size={14} className="ml-0.5 opacity-70" />
                </Chip>
              )
            })}
          </div>
        ) : (
          <span className="text-caption text-label-secondary">{ru.coachAi.thought.distortionsEmpty}</span>
        )}
      </div>

      {/* Вторичная выгода */}
      {payoff && (
        <div className="flex flex-col gap-0.5 rounded-field bg-card/60 p-1">
          <span className="text-caption font-semibold text-label-secondary">
            {ru.coachAi.thought.payoffLabel}
          </span>
          <p className="text-body text-label">{payoff}</p>
        </div>
      )}

      {/* Взвешенная контр-мысль */}
      {counter && (
        <div className="flex flex-col gap-1 rounded-field bg-card/60 p-1">
          <div className="flex items-center gap-0.5 text-label-secondary">
            <Icon icon={Lightbulb} size={16} />
            <span className="text-caption font-semibold">{ru.coachAi.thought.counterLabel}</span>
          </div>
          <p className="text-body text-label">{counter}</p>
          {onTakeCounter && (
            <Button
              variant="secondary"
              size="small"
              className="max-w-full self-start"
              disabled={isCounterTaken}
              onClick={() => onTakeCounter(counter)}
            >
              <Icon icon={isCounterTaken ? Check : Lightbulb} size={16} />
              {isCounterTaken ? ru.coachAi.thought.counterTaken : ru.coachAi.thought.takeCounter}
            </Button>
          )}
        </div>
      )}

      {/* Микро-действие */}
      {action && (
        <div className="flex flex-col gap-1 rounded-field bg-card/60 p-1">
          <span className="text-caption font-semibold text-label-secondary">
            {ru.coachAi.thought.actionLabel}
          </span>
          <p className="text-body text-label">
            {action.text} <span className="text-caption text-label-secondary">{ru.coachAi.thought.minutesShort(action.minutes)}</span>
          </p>
          {onTakeAction && (
            <Button
              variant="secondary"
              size="small"
              className="max-w-full self-start"
              disabled={isActionAdded}
              onClick={() => onTakeAction(action.text, action.minutes)}
            >
              <Icon icon={isActionAdded ? Check : CalendarPlus} size={16} />
              {isActionAdded ? ru.coachAi.thought.addedToToday : ru.coachAi.thought.addToToday}
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
