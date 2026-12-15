import type { SVGProps } from 'react'

export interface OpenEyesMarkProps extends Omit<SVGProps<SVGSVGElement>, 'width' | 'height'> {
  /** Размер знака в px (по умолчанию 28). */
  size?: number
}

/**
 * Фирменный микро-знак OpenEyes в духе «Орбиты»:
 * две чистые линии — дуга века и радужка-орбита со зрачком.
 */
export function OpenEyesMark({ size = 28, className = '', ...rest }: OpenEyesMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      <path
        d="M3.5 16C7.2 10.2 11.4 7.5 16 7.5C20.6 7.5 24.8 10.2 28.5 16C24.8 21.8 20.6 24.5 16 24.5C11.4 24.5 7.2 21.8 3.5 16Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="16"
        cy="16"
        r="5.2"
        stroke="currentColor"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <circle cx="16" cy="16" r="2.1" fill="currentColor" />
    </svg>
  )
}
