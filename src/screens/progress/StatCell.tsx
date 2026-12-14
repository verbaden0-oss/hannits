import type { ReactNode } from 'react'

export interface StatCellProps {
  label: string
  value: string
  /** Точка цвета кольца, к которому относится число (класс фона). */
  dot?: string
  /** Значок справа от подписи. */
  icon: ReactNode
  /** Строка под числом: сравнение, пояснение. */
  note?: ReactNode
}

/** Вложенная плашка с одним числом. Соседние делят строку, а если крупному шрифту тесно — встают друг под друга. */
export function StatCell({ label, value, dot, icon, note }: StatCellProps) {
  return (
    <div className="flex min-w-min flex-1 flex-col gap-0.5 rounded-button bg-inset p-1.5">
      <div className="flex min-h-[var(--stride-text-emoji)] items-center justify-between gap-0.5">
        <span className="flex items-center gap-0.5 text-caption text-label-secondary">
          {dot && <span className={['size-[var(--stride-history-dot)] shrink-0 rounded-full', dot].join(' ')} aria-hidden="true" />}
          {label}
        </span>
        {icon}
      </div>
      <span className="whitespace-nowrap text-body font-bold tabular-nums">{value}</span>
      {note}
    </div>
  )
}
