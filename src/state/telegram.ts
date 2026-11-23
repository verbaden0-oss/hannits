import { useCallback, useEffect, useRef, useState } from 'react'
import { TelegramError, telegramRequest, type TelegramSettings, type TelegramStatus, type TelegramLink, type TelegramHistory } from '../db/telegram'
import { useSyncStore } from './sync'

function initialSettings(): TelegramSettings {
  return { habits: true, tasks: true, daily: true, commands: false, dailyTime: '08:00', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' }
}

export function useTelegramNotifications(active: boolean) {
  const session = useSyncStore((state) => state.session)
  const [status, setStatus] = useState<TelegramStatus | null>(null)
  const [settings, setSettings] = useState(initialSettings)
  const [link, setLink] = useState<TelegramLink | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<'saved' | 'tested' | null>(null)
  const [history, setHistory] = useState<(TelegramHistory & { userId: string }) | null>(null)
  const [historyError, setHistoryError] = useState(false)
  const epoch = useRef(0)
  const historyVersion = useRef(0)
  const locked = useRef(false)

  useEffect(() => {
    epoch.current++
    historyVersion.current++
    setStatus(null)
    setLink(null)
    setError(null)
    setNotice(null)
    setHistory(null)
    setHistoryError(false)
    setSettings(initialSettings())
  }, [session?.userId])

  const refreshHistory = useCallback(async () => {
    const current = useSyncStore.getState().session
    if (!current) return
    const version = epoch.current
    const requestVersion = ++historyVersion.current
    const isCurrent = () => epoch.current === version && historyVersion.current === requestVersion &&
      useSyncStore.getState().session?.userId === current.userId
    try {
      const next = await telegramRequest<TelegramHistory>(current.token, 'history')
      if (!isCurrent()) return
      setHistory({ ...next, userId: current.userId })
      setHistoryError(false)
    } catch {
      if (isCurrent()) { setHistory(null); setHistoryError(true) }
    }
  }, [])

  const refresh = useCallback(async () => {
    const current = useSyncStore.getState().session
    if (!current) return
    const version = epoch.current
    const historyRequest = refreshHistory()
    try {
      const next = await telegramRequest<TelegramStatus>(current.token, 'status')
      if (epoch.current !== version) return
      setStatus(next)
      setError(null)
      if (next.connected && next.state === 'linked') setLink(null)
      // Keep the browser's timezone for first-time setup; preserve server settings after setup.
      setSettings(next.initialized
        ? { ...initialSettings(), ...next.settings, commands: next.settings.commands === true }
        : initialSettings())
    } catch (e) {
      if (epoch.current === version) setError(e instanceof TelegramError ? e.code : 'server-unavailable')
    } finally { await historyRequest }
  }, [refreshHistory])

  useEffect(() => {
    if (!active || !session) return
    void refresh()
    return () => { epoch.current++; setLink(null) }
  }, [active, session?.userId, refresh])

  useEffect(() => {
    if (!active || !link) return
    const timer = setInterval(() => {
      if (Date.now() >= link.expires) { setLink(null); setError('link-expired') }
      else void refresh()
    }, 3000)
    return () => clearInterval(timer)
  }, [active, link, refresh])

  async function run(action: 'link' | 'settings' | 'test' | 'connection') {
    if (locked.current) return
    const current = useSyncStore.getState().session
    if (!current) { setError('auth-required'); return }
    const version = epoch.current
    locked.current = true
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      if (action === 'link') {
        await useSyncStore.getState().syncNow()
        if (useSyncStore.getState().status !== 'idle') throw new TelegramError('sync-required')
      }
      if (epoch.current !== version) return
      const latest = useSyncStore.getState().session
      if (!latest || latest.userId !== current.userId) return
      const result = await telegramRequest<TelegramLink | TelegramStatus>(latest.token, action,
        action === 'connection' ? 'DELETE' : action === 'settings' ? 'PUT' : 'POST',
        action === 'link' || action === 'settings' ? settings : undefined)
      if (epoch.current !== version) return
      if (action === 'link') {
        const candidate = result as TelegramLink
        if (!/^https:\/\/t\.me\/[A-Za-z0-9_]+\?start=[A-Za-z0-9_-]{32}$/.test(candidate.link)) throw new TelegramError('server-unavailable')
        setLink(candidate)
      } else if (action === 'test') {
        setNotice('tested')
      } else {
        setStatus(result as TelegramStatus)
        setLink(null)
        setNotice(action === 'settings' ? 'saved' : null)
        if (action === 'connection') {
          historyVersion.current++
          setHistory({ items: [], userId: current.userId })
          setHistoryError(false)
        }
      }
      if (action !== 'connection') await refreshHistory()
    } catch (e) {
      if (epoch.current === version) setError(e instanceof TelegramError ? e.code : 'server-unavailable')
    } finally { locked.current = false; setBusy(false) }
  }
  return { signedIn: Boolean(session), status, settings, setSettings, link, busy, error, notice, refresh,
    history: history?.userId === session?.userId ? history : null, historyError,
    connect: () => run('link'), save: () => run('settings'), test: () => run('test'), disconnect: () => run('connection') }
}
