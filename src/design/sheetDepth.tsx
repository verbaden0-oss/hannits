import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

/**
 * Глубина шторок: сколько шторок открыто сейчас. Экран под ними слегка уменьшается (SPEC),
 * какую бы шторку ни открыли — «+», действия привычки, правку, подтверждение.
 */
interface SheetDepth {
  depth: number
  /** Шторка открылась; вернуть функцию «закрылась». */
  push: () => () => void
}

const SheetDepthContext = createContext<SheetDepth | null>(null)

export function SheetDepthProvider({ children }: { children: ReactNode }) {
  const [depth, setDepth] = useState(0)
  const push = useCallback(() => {
    setDepth((d) => d + 1)
    let released = false
    return () => {
      if (released) return
      released = true
      setDepth((d) => Math.max(0, d - 1))
    }
  }, [])
  const value = useMemo(() => ({ depth, push }), [depth, push])
  return <SheetDepthContext.Provider value={value}>{children}</SheetDepthContext.Provider>
}

/** Число открытых шторок (для фона приложения). */
export function useSheetDepth(): number {
  return useContext(SheetDepthContext)?.depth ?? 0
}

/** Шторка сообщает о себе, пока открыта. Без провайдера (тесты) — ничего не делает. */
export function useRegisterSheet(open: boolean): void {
  const push = useContext(SheetDepthContext)?.push
  useEffect(() => {
    if (!open || !push) return
    return push()
  }, [open, push])
}
