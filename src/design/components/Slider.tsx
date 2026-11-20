export interface SliderProps {
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  label: string
  /** Подписи под концами шкалы. */
  minLabel?: string
  maxLabel?: string
  /** Текст текущего значения справа от подписи. */
  valueText?: string
}

/** Ползунок с подписью и значением; нативный input ради доступности и жестов. */
export function Slider({ value, min, max, step = 1, onChange, label, minLabel, maxLabel, valueText }: SliderProps) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="flex items-baseline justify-between gap-1">
        <span className="text-body">{label}</span>
        {valueText && <span className="text-body font-semibold text-accent">{valueText}</span>}
      </span>
      <input
        type="range"
        className="slider"
        style={{ ['--fill' as string]: `${max > min ? ((value - min) / (max - min)) * 100 : 0}%` }}
        aria-valuetext={valueText}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {(minLabel || maxLabel) && (
        <span className="flex justify-between text-caption text-label-secondary">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </span>
      )}
    </label>
  )
}
