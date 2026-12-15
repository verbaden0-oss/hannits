import type { ReactNode } from 'react'
import { ru } from '../../content/ru'
import { Button } from './Button'
import { Sheet } from './Sheet'

export interface ConfirmSheetProps {
  open: boolean
  title: string
  message?: string
  children?: ReactNode
  confirmLabel: string
  /** Опасное действие — красная кнопка. */
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
  /** Второй, безопасный вариант (например, «Оставить данные»). Показывается над основным. */
  altLabel?: string
  onAlt?: () => void
}

/** Подтверждение в стиле iOS (вместо системного confirm): основное действие, по желанию — второй вариант, «Отмена». */
export function ConfirmSheet({ open, title, message, children, confirmLabel, danger = false, onConfirm, onClose, altLabel, onAlt }: ConfirmSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} label={title}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{title}</h2>
        {message && <p className="text-body text-label-secondary">{message}</p>}
        {children}
        {altLabel && onAlt && (
          <Button
            className="mt-1"
            onClick={() => {
              onAlt()
              onClose()
            }}
          >
            {altLabel}
          </Button>
        )}
        <Button
          className={altLabel ? '' : 'mt-1'}
          variant={danger ? 'destructive' : altLabel ? 'secondary' : 'primary'}
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {confirmLabel}
        </Button>
        <Button variant="secondary" className="bg-inset text-label" onClick={onClose}>
          {ru.common.cancel}
        </Button>
      </div>
    </Sheet>
  )
}
