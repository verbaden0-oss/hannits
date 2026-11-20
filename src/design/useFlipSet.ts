import { useCallback, useState } from 'react'

/** Набор id перевёрнутых плиток и переключатель одной стороны (общий для «Пути» и «Прогресса»). */
export function useFlipSet(): [ReadonlySet<string>, (id: string) => void] {
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set())
  const toggle = useCallback((id: string) => {
    setFlipped((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }, [])
  return [flipped, toggle]
}
