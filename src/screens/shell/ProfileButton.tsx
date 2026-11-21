import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { User } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { useSyncStore } from '../../state/sync'

/** Единая кнопка перехода в «Профиль» в левом верхнем углу главных вкладок (44×44 px). */
export function ProfileButton() {
  const m = useMotion()
  const navigate = useNavigate()
  const session = useSyncStore((s) => s.session)
  const initial = session?.email.trim().charAt(0).toUpperCase() || null

  return (
    <motion.button
      type="button"
      whileTap={m.pressIcon.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        navigate('/profile')
      }}
      aria-label={ru.tabs.profile}
      className="touch flex items-center justify-center"
    >
      <span className="flex size-4 items-center justify-center rounded-full bg-accent/15 text-caption font-bold text-accent">
        {initial ? initial : <Icon icon={User} size={18} />}
      </span>
    </motion.button>
  )
}
