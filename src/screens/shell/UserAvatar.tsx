import { User } from 'lucide-react'
import { Icon } from '../../design/components'

export interface UserAvatarProps {
  src?: string | null
  name?: string | null
  email?: string | null
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'size-4 text-caption',
  md: 'size-[var(--stride-avatar)] text-title',
  lg: 'size-9 text-large-title',
}

const ICON_SIZES: Record<NonNullable<UserAvatarProps['size']>, number> = {
  sm: 18,
  md: 24,
  lg: 32,
}

/** Единый аватар пользователя: кастомное фото, инициал имени/email или системная иконка. */
export function UserAvatar({ src, name, email, size = 'md', className = '' }: UserAvatarProps) {
  const initialSource = (name?.trim() || email?.trim() || '').charAt(0).toUpperCase()

  return (
    <span
      className={[
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/15 font-bold text-accent ring-1 ring-separator/25',
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
    >
      {src ? (
        <img
          src={src}
          alt=""
          className="size-full object-cover"
          draggable={false}
        />
      ) : initialSource ? (
        <span>{initialSource}</span>
      ) : (
        <Icon icon={User} size={ICON_SIZES[size]} />
      )}
    </span>
  )
}
