import { motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { openAddSheet } from '../../design/navigation'

/** Кнопка «+» в шапке вкладки: открывает общую шторку создания. */
export function AddButton() {
  const m = useMotion()
  return (
    <motion.button
      type="button"
      whileTap={m.pressIcon.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        openAddSheet()
      }}
      aria-label={ru.add.button}
      className="touch flex items-center justify-center text-accent"
    >
      <Icon icon={Plus} size={22} />
    </motion.button>
  )
}