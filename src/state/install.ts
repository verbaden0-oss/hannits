import { create } from 'zustand'
import { Capacitor } from '@capacitor/core'
import { readRaw, writeRaw } from './local'
import { isIos, isStandalone } from './reminders'

/** Событие Chrome/Android «можно установить» (нет в стандартных типах DOM). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'stride:install-dismissed'
/** [решение] «Не сейчас» прячет подсказку на неделю. */
const DISMISS_DAYS = 7

interface InstallState {
  deferred: BeforeInstallPromptEvent | null
  installed: boolean
  dismissedAt: number | null
  dismiss(): void
  /** Android/Chrome: системный диалог. Возвращает true, если установили. */
  prompt(): Promise<boolean>
}

function readDismissed(): number | null {
  const raw = readRaw(DISMISS_KEY)
  return raw ? Number(raw) : null
}

export const useInstallStore = create<InstallState>()((set, get) => ({
  deferred: null,
  installed: false,
  dismissedAt: readDismissed(),
  dismiss() {
    const now = Date.now()
    writeRaw(DISMISS_KEY, String(now))
    set({ dismissedAt: now })
  },
  async prompt() {
    const event = get().deferred
    if (!event) return false
    await event.prompt()
    const choice = await event.userChoice
    set({ deferred: null, installed: choice.outcome === 'accepted' })
    return choice.outcome === 'accepted'
  },
}))

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    useInstallStore.setState({ deferred: e as BeforeInstallPromptEvent })
  })
  window.addEventListener('appinstalled', () => useInstallStore.setState({ installed: true, deferred: null }))
}

export type InstallMode = 'prompt' | 'ios' | null

/** Как предлагать установку: системный диалог, инструкция для iPhone или никак. */
export function useInstallMode(): InstallMode {
  const deferred = useInstallStore((s) => s.deferred)
  const installed = useInstallStore((s) => s.installed)
  const dismissedAt = useInstallStore((s) => s.dismissedAt)
  if (installed || Capacitor.isNativePlatform() || isStandalone()) return null
  if (dismissedAt !== null && Date.now() - dismissedAt < DISMISS_DAYS * 86_400_000) return null
  if (deferred) return 'prompt'
  if (isIos()) return 'ios'
  return null
}
