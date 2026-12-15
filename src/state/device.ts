/**
 * Настройки этого устройства — не синхронизируются с аккаунтом.
 * Тема: тёмная на iPad не должна переключать iPhone (раньше тема жила в профиле и ездила между устройствами).
 * privacyBlur: скрытие экрана в переключателе задач iOS (включено по умолчанию независимо от Face ID).
 * lastSurpriseAt / lastRollWon: "горячие" поля профиля, которые менялись после каждой отметки и затирали
 * имя/идентичность/напоминание при слиянии с сервера (Z3 аудит 2026-11-19). Перенесены на устройство.
 */

import { create } from 'zustand'
import type { ThemeSetting } from '../db/types'
import { THEME_KEY, readRaw, writeRaw } from './local'
import { setNativePrivacyBlur } from './nativeIos'
import { useProfileStore } from './profile'

export const PRIVACY_BLUR_KEY = 'stride:privacy-blur'
export const TEXT_SCALE_KEY = 'stride:text-scale'
export const TEXT_SCALES = [100, 115, 130, 150] as const
export type TextScale = (typeof TEXT_SCALES)[number]
const SURPRISE_KEY = 'stride:lastSurpriseAt'
const ROLL_KEY = 'stride:lastRollWon'

function isTheme(v: unknown): v is ThemeSetting {
  return v === 'system' || v === 'light' || v === 'dark'
}

function isTextScale(v: unknown): v is TextScale {
  return v === 100 || v === 115 || v === 130 || v === 150
}

function readTheme(): ThemeSetting | null {
  const v = readRaw(THEME_KEY)
  return isTheme(v) ? v : null
}

function readTextScale(): TextScale {
  const raw = readRaw(TEXT_SCALE_KEY)
  const parsed = raw ? Number(raw) : 100
  return isTextScale(parsed) ? parsed : 100
}

function readPrivacyBlur(): boolean {
  return readRaw(PRIVACY_BLUR_KEY) !== 'false'
}

function readSurprise(): string | null {
  return readRaw(SURPRISE_KEY)
}

function writeSurprise(v: string | null): void {
  writeRaw(SURPRISE_KEY, v)
}

function readRoll(): boolean {
  const v = readRaw(ROLL_KEY)
  return v === 'true'
}

function writeRoll(v: boolean): void {
  writeRaw(ROLL_KEY, v ? 'true' : 'false')
}

interface DeviceState {
  theme: ThemeSetting
  setTheme(theme: ThemeSetting): void
  /** Перенос темы из профиля (до 2026-11-18), если на устройстве её ещё нет. */
  adoptLegacyTheme(): void
  textScale: TextScale
  setTextScale(scale: TextScale): void
  privacyBlur: boolean
  setPrivacyBlur(enabled: boolean): void
  // Сюрприз (Z3)
  lastSurpriseAt: string | null
  setLastSurpriseAt(date: string | null): void
  lastRollWon: boolean
  setLastRollWon(v: boolean): void
}

export const useDeviceStore = create<DeviceState>()((set) => ({
  theme: readTheme() ?? 'system',
  setTheme(theme) {
    writeRaw(THEME_KEY, theme)
    set({ theme })
  },
  adoptLegacyTheme() {
    if (readTheme() !== null) return
    const legacy = useProfileStore.getState().profile.settings.theme
    if (isTheme(legacy) && legacy !== 'system') useDeviceStore.getState().setTheme(legacy)
  },
  textScale: readTextScale(),
  setTextScale(scale) {
    writeRaw(TEXT_SCALE_KEY, scale === 100 ? null : String(scale))
    set({ textScale: scale })
  },
  privacyBlur: readPrivacyBlur(),
  setPrivacyBlur(enabled) {
    writeRaw(PRIVACY_BLUR_KEY, enabled ? 'true' : 'false')
    set({ privacyBlur: enabled })
    void setNativePrivacyBlur(enabled)
  },
  lastSurpriseAt: readSurprise(),
  setLastSurpriseAt(date) {
    writeSurprise(date)
    set({ lastSurpriseAt: date })
  },
  lastRollWon: readRoll(),
  setLastRollWon(v) {
    writeRoll(v)
    set({ lastRollWon: v })
  },
}))
