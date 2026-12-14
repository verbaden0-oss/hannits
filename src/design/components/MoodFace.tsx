export interface MoodFaceProps {
  /** Настроение 1–5: от тяжёлого к отличному. */
  score: number
  /** Размер: число px или CSS-длина. По умолчанию — --stride-text-emoji. */
  size?: number | string
  className?: string
}

const COLORS = [
  'var(--color-ring-red-label)',
  'var(--color-warning)',
  'var(--color-accent)',
  'var(--color-ring-blue-label)',
  'var(--color-ring-green-label)',
] as const

const MOUTHS = [
  'M10.4 22.6Q16 16.8 21.6 22.6',
  'M11 21.8Q16 18.4 21 21.8',
  'M11.4 20.6H20.6',
  'M10.8 19.2Q16 23.8 21.2 19.2',
  'M9.8 18.4H22.2Q21.4 25 16 25Q10.6 25 9.8 18.4Z',
] as const

function level(score: number): number {
  return Math.max(1, Math.min(5, Math.round(score))) - 1
}

/** Цвет настроения из токенов — для подписей и столбиков рядом с лицом. */
export function moodColor(score: number): string {
  return COLORS[level(score)]
}

/** Лицо настроения в цветах «Орбиты» вместо системного эмодзи. Декоративное: подпись даёт родитель. */
export function MoodFace({ score, size = 'var(--stride-text-emoji)', className }: MoodFaceProps) {
  const index = level(score)
  const color = COLORS[index]
  const great = index === 4
  return (
    <svg
      viewBox="0 0 32 32"
      className={['shrink-0', className ?? ''].join(' ')}
      style={{ width: size, height: size, color }}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-mood={index + 1}
    >
      <circle cx={16} cy={16} r={14.4} strokeWidth={1.6} style={{ fill: `color-mix(in srgb, ${color} 20%, transparent)` }} />
      {great ? (
        <path d="M9.6 13.6Q11.4 11 13.2 13.6M18.8 13.6Q20.6 11 22.4 13.6" />
      ) : (
        <g fill="currentColor" stroke="none">
          <circle cx={11.4} cy={13.4} r={1.7} />
          <circle cx={20.6} cy={13.4} r={1.7} />
        </g>
      )}
      {index === 0 && <path d="M8.6 9.4L12.4 10.8M23.4 9.4L19.6 10.8" strokeWidth={1.6} />}
      <path d={MOUTHS[index]} fill={great ? 'currentColor' : 'none'} />
    </svg>
  )
}
