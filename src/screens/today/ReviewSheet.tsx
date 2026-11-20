import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ru } from '../../content/ru'
import { Button, Sheet } from '../../design/components'
import { useMotion } from '../../design/motion'
import { haptic } from '../../design/haptics'
import { useSkillStore } from '../../state/skills'
import { useDueCards } from '../../state/skillViews'
import { useUiStore } from '../../state/ui'

export interface ReviewSheetProps {
  open: boolean
  onClose: () => void
}

/** Общая сессия повторения: карточки всех навыков подряд — вопрос → ответ → «помню / забыл». */
export function ReviewSheet({ open, onClose }: ReviewSheetProps) {
  const m = useMotion()
  const due = useDueCards()
  const reviewCard = useSkillStore((s) => s.reviewCard)
  const toast = useUiStore((s) => s.toast)
  const [revealed, setRevealed] = useState(false)
  const [done, setDone] = useState(0)

  useEffect(() => {
    if (open) {
      setRevealed(false)
      setDone(0)
    }
  }, [open])

  const current = due[0]

  const answer = async (success: boolean) => {
    if (!current) return
    haptic()
    setRevealed(false)
    try {
      await reviewCard(current.card.id, success)
      setDone((n) => n + 1)
    } catch {
      toast(ru.common.saveError)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} label={ru.today.reviewTitle}>
      <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
        <div className="flex items-baseline justify-between gap-1">
          <h2 className="text-title font-bold">{ru.today.reviewTitle}</h2>
          {current && <span className="text-caption tabular-nums text-label-secondary">{ru.today.reviewLeft(due.length)}</span>}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {current ? (
            <motion.div key={current.card.id} variants={m.screen} initial="initial" animate="animate" exit="exit" transition={m.spring} className="flex flex-col gap-2">
              <div className="flex flex-col gap-1 rounded-card bg-background p-2">
                <span className="text-caption font-semibold uppercase text-label-secondary">{current.skillTitle}</span>
                <p className="text-title font-bold">{current.card.front}</p>
                {revealed && <p className="text-body text-label-secondary">{current.card.back}</p>}
              </div>
              {revealed ? (
                <div className="flex gap-1">
                  <Button variant="secondary" className="flex-1 bg-background" onClick={() => void answer(false)}>
                    {ru.skill.cardForgot}
                  </Button>
                  <Button className="flex-1" onClick={() => void answer(true)}>
                    {ru.skill.cardRemember}
                  </Button>
                </div>
              ) : (
                <Button onClick={() => setRevealed(true)}>{ru.skill.cardShow}</Button>
              )}
            </motion.div>
          ) : (
            <motion.div key="done" variants={m.fade} initial="initial" animate="animate" exit="exit" className="flex flex-col gap-2">
              <p className="text-body">{ru.today.reviewDone(done)}</p>
              <Button onClick={onClose}>{ru.common.done}</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Sheet>
  )
}
