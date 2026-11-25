import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ru } from '../../content/ru'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { useProfileStore } from '../../state/profile'
import { useSyncStore } from '../../state/sync'
import { UserAvatar } from './UserAvatar'

/** Единая кнопка перехода в «Профиль» в левом верхнем углу главных вкладок (44×44 px). */
export function ProfileButton() {
  const m = useMotion()
  const navigate = useNavigate()
  const avatar = useProfileStore((s) => s.profile.avatar)
  const name = useProfileStore((s) => s.profile.name)
  const session = useSyncStore((s) => s.session)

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
      <UserAvatar src={avatar} name={name} email={session?.email} size="sm" />
    </motion.button>
  )
}
