import { useEffect, useRef, useState } from 'react'
import { Trash2, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, ConfirmSheet, Icon, Sheet, Toggle } from '../../design/components'
import { useRecoveryStore } from '../../state/recovery'
import { useUiStore } from '../../state/ui'

export interface RecoverySettingsSheetProps {
  open: boolean
  onClose: () => void
  focus?: 'barriers' | null
}

function ListEditor({
  title,
  hint,
  items,
  placeholder,
  addLabel,
  onAdd,
  onRemove,
}: {
  title: string
  hint: string
  items: readonly string[]
  placeholder: string
  addLabel: string
  onAdd: (value: string) => void
  onRemove: (index: number) => void
}) {
  const [text, setText] = useState('')
  const add = () => {
    const value = text.trim()
    if (!value) return
    onAdd(value)
    setText('')
  }
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-body font-semibold">{title}</span>
      <span className="text-caption text-label-secondary">{hint}</span>
      {items.length > 0 && (
        <ul className="flex flex-col">
          {items.map((item, i) => (
            <li key={`${item}-${i}`} className="row-separator-icon flex items-center gap-1 py-1">
              <span className="flex-1 text-body">{item}</span>
              <button
                type="button"
                onClick={() => onRemove(i)}
                aria-label={`${ru.plan.task.delete}: ${item}`}
                className="touch flex items-center justify-center text-label-secondary"
              >
                <Icon icon={X} size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-1">
        <input className="field flex-1 bg-background" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={title} />
        <Button variant="secondary" className="bg-background" onClick={add} disabled={!text.trim()}>
          {addLabel}
        </Button>
      </div>
    </div>
  )
}

/** Настройки восстановления: включение, деньги, дата старта, ценности, триггеры, удаление данных. */
export function RecoverySettingsSheet({ open, onClose, focus = null }: RecoverySettingsSheetProps) {
  const plan = useRecoveryStore((s) => s.plan)
  const update = useRecoveryStore((s) => s.update)
  const setEnabled = useRecoveryStore((s) => s.setEnabled)
  const clear = useRecoveryStore((s) => s.clear)
  const toast = useUiStore((s) => s.toast)

  const [confirmDelete, setConfirmDelete] = useState(false)
  const barriersRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open && focus === 'barriers') barriersRef.current?.scrollIntoView({ block: 'center' })
  }, [open, focus])

  const addToList = (key: 'values' | 'warningSigns' | 'triggers' | 'barriers') => (value: string) => {
    void update({ [key]: [...plan[key], value] })
  }
  const addBarrierIdea = (value: string) => {
    if (plan.barriers.includes(value)) return
    void update({ barriers: [...plan.barriers, value] })
      .then(() => toast(ru.plan.recovery.barrierIdeaAdded))
      .catch(() => toast(ru.common.saveError))
  }
  const removeFromList = (key: 'values' | 'warningSigns' | 'triggers' | 'barriers') => (index: number) => {
    const list = plan[key]
    void update({ [key]: [...list.slice(0, index), ...list.slice(index + 1)] } as Partial<Omit<typeof plan, 'id'>>)
  }

  return (
    <Sheet open={open} onClose={onClose} label={ru.plan.recovery.settingsTitle}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{ru.plan.recovery.settingsTitle}</h2>

        <Toggle
          checked={plan.enabled}
          onChange={(on) => {
            void setEnabled(on)
            toast(on ? ru.plan.recovery.enabledToast : ru.plan.recovery.disabledToast)
          }}
          label={ru.plan.recovery.enableTitle}
        >
          {ru.plan.recovery.enableTitle}
        </Toggle>
        <p className="text-caption text-label-secondary">{ru.plan.recovery.enableHint}</p>

        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.startLabel}</span>
          <input
            type="date"
            className="field bg-background"
            value={plan.startedAt ?? ''}
            onChange={(e) => void update({ startedAt: e.target.value || null })}
            aria-label={ru.plan.recovery.startLabel}
          />
        </label>

        <div className="flex gap-1">
          <label className="flex flex-1 flex-col gap-0.5">
            <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.moneyLabel}</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              className="field bg-background"
              value={plan.dailySpend ?? ''}
              onChange={(e) => void update({ dailySpend: e.target.value ? Number(e.target.value) : null })}
              aria-label={ru.plan.recovery.moneyLabel}
            />
          </label>
          <label className="flex w-[28%] flex-col gap-0.5">
            <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.currencyLabel}</span>
            <input
              className="field bg-background"
              value={plan.currency}
              maxLength={4}
              onChange={(e) => void update({ currency: e.target.value })}
              aria-label={ru.plan.recovery.currencyLabel}
            />
          </label>
        </div>

        {/* Контакт экстренной поддержки («Кому позвонить, когда тяжело») */}
        <div className="flex flex-col gap-0.5 rounded-field bg-card/60 p-1">
          <span className="text-body font-semibold">{ru.coachAi.recoverySettings.contactTitle}</span>
          <span className="text-caption text-label-secondary">{ru.coachAi.recoverySettings.contactHint}</span>
          <div className="mt-0.5 flex flex-col gap-1">
            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">
                {ru.coachAi.recoverySettings.contactNameLabel}
              </span>
              <input
                className="field bg-background"
                value={plan.supportContact?.name ?? ''}
                maxLength={60}
                placeholder={ru.coachAi.recoverySettings.contactNamePlaceholder}
                onChange={(e) => {
                  const name = e.target.value
                  const currentPhone = plan.supportContact?.phone ?? ''
                  void update({
                    supportContact: name || currentPhone ? { name, phone: currentPhone } : null,
                  })
                }}
                aria-label={ru.coachAi.recoverySettings.contactNameLabel}
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">
                {ru.coachAi.recoverySettings.contactPhoneLabel}
              </span>
              <input
                type="tel"
                className="field bg-background"
                value={plan.supportContact?.phone ?? ''}
                maxLength={30}
                placeholder={ru.coachAi.recoverySettings.contactPhonePlaceholder}
                onChange={(e) => {
                  const phone = e.target.value
                  const currentName = plan.supportContact?.name ?? ''
                  void update({
                    supportContact: currentName || phone ? { name: currentName, phone } : null,
                  })
                }}
                aria-label={ru.coachAi.recoverySettings.contactPhoneLabel}
              />
            </label>
          </div>
        </div>

        <ListEditor
          title={ru.plan.recovery.valuesTitle}
          hint={ru.plan.recovery.valuesHint}
          items={plan.values}
          placeholder={ru.plan.recovery.valuePlaceholder}
          addLabel={ru.plan.recovery.addValue}
          onAdd={addToList('values')}
          onRemove={removeFromList('values')}
        />
        <ListEditor
          title={ru.plan.recovery.warningTitle}
          hint={ru.plan.recovery.warningHint}
          items={plan.warningSigns}
          placeholder={ru.plan.recovery.warningPlaceholder}
          addLabel={ru.plan.recovery.addValue}
          onAdd={addToList('warningSigns')}
          onRemove={removeFromList('warningSigns')}
        />
        <ListEditor
          title={ru.plan.recovery.triggersTitle}
          hint={ru.plan.recovery.triggersHint}
          items={plan.triggers}
          placeholder={ru.plan.recovery.triggerPlaceholder}
          addLabel={ru.plan.recovery.addValue}
          onAdd={addToList('triggers')}
          onRemove={removeFromList('triggers')}
        />
        <div ref={barriersRef}>
          <ListEditor
            title={ru.plan.recovery.barriersTitle}
            hint={ru.plan.recovery.barriersHint}
            items={plan.barriers}
            placeholder={ru.plan.recovery.barrierPlaceholder}
            addLabel={ru.plan.recovery.addValue}
            onAdd={addToList('barriers')}
            onRemove={removeFromList('barriers')}
          />
          <div className="mt-1 flex flex-col gap-0.5">
            <h3 className="text-body font-semibold">{ru.plan.recovery.barrierIdeas.title}</h3>
            <p className="text-caption text-label-secondary">{ru.plan.recovery.barrierIdeas.hint}</p>
            <ul className="flex flex-col gap-0.5">
              {ru.plan.recovery.barrierIdeas.items.map((idea) => {
                const added = plan.barriers.includes(idea)
                return (
                  <li key={idea}>
                    <Button
                      variant="secondary"
                      className="w-full justify-between bg-background text-left"
                      disabled={added}
                      onClick={() => addBarrierIdea(idea)}
                    >
                      <span className="min-w-0 flex-1 break-words">{idea}</span>
                      <span className="shrink-0 text-caption">{added ? ru.plan.recovery.barrierIdeas.added : ru.plan.recovery.barrierIdeas.add}</span>
                    </Button>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>

        <p className="mt-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>
        <Button variant="secondary" className="bg-background text-danger" onClick={() => setConfirmDelete(true)}>
          <Icon icon={Trash2} size={20} />
          {ru.plan.recovery.deleteData}
        </Button>
      </div>

      <ConfirmSheet
        open={confirmDelete}
        title={ru.plan.recovery.deleteTitle}
        message={ru.plan.recovery.deleteHint}
        confirmLabel={ru.plan.recovery.deleteAction}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          void clear().then(() => {
            toast(ru.plan.recovery.deleted)
            onClose()
          }).catch(() => toast(ru.common.saveError))
        }}
      />
    </Sheet>
  )
}
