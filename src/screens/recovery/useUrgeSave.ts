import { useCallback, useEffect, useRef, useState } from 'react'
import { today } from '../../engine/dates'
import { useRecoveryStore } from '../../state/recovery'
import { saveUrge } from '../../state/urges'

/** Один запрос на форму, в том числе при двух нажатиях до перерисовки кнопки. */
export function useUrgeSave() {
  const refreshUrges = useRecoveryStore((s) => s.refreshUrges)
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed' | 'saved'>('idle')
  const request = useRef<Promise<void> | null>(null)

  useEffect(() => () => { request.current = null }, [])

  const reset = useCallback(() => {
    request.current = null
    setStatus('idle')
  }, [])

  const save = async (urge: string, intensity: number, emotion: string) => {
    if (request.current) return false
    setStatus('saving')
    const pending = saveUrge({ date: today(), urge: urge.trim() || '—', intensity, emotion: emotion.trim() || null })
    request.current = pending
    try {
      await pending
    } catch {
      if (request.current === pending) {
        request.current = null
        setStatus('failed')
      }
      return false
    }
    refreshUrges()
    // После ухода с экрана не закрываем уже другую форму или новый маршрут.
    if (request.current !== pending) return false
    setStatus('saved')
    return true
  }

  return { save, reset, status, busy: status === 'saving' || status === 'saved' }
}
