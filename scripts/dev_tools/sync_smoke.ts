/**
 * sync_smoke.ts — сквозная проверка синхронизации на настоящем PocketBase (не входит в `bun run test`: нужен сервер).
 *
 *   $env:PB_URL='http://127.0.0.1:8090'; bun scripts/dev_tools/sync_smoke.ts
 *
 * Регистрирует двух временных пользователей, гоняет два «устройства» (две базы в памяти):
 * передача данных, конфликт правок, удаление, отказ старой версии, изоляция чужих записей.
 */

import Dexie from 'dexie'
import { IDBKeyRange, indexedDB } from 'fake-indexeddb'
import { StrideDB } from '../../src/db/schema'
import { createPocketBaseApi, remoteId, type Session } from '../../src/db/sync/api'
import { syncOnce } from '../../src/db/sync/run'
import type { Habit } from '../../src/db/types'

// Две базы «устройств» — в памяти (Bun без IndexedDB).
Dexie.dependencies.indexedDB = indexedDB
Dexie.dependencies.IDBKeyRange = IDBKeyRange

const base = process.env.PB_URL ?? 'http://127.0.0.1:8090'
const api = createPocketBaseApi(base)
let failures = 0

function check(ok: boolean, label: string): void {
  console.log(`${ok ? '✓' : '✗'} ${label}`)
  if (!ok) failures++
}

const habit = (id: string, title: string): Habit => ({
  id, catalogId: null, title, mini: 'm', full: 'f', anchor: null, days: [1, 2, 3, 4, 5, 6, 7], time: null, color: 'blue', icon: 'sun',
  level: 0, progression: ['m', 'f'], identity: null, place: null, fallback: null, allowance: null, contractSigned: null,
  createdAt: '2026-11-10', levelChangedAt: null, archived: false,
})

const stamp = Date.now()
const user = await api.register(`smoke-${stamp}@stride.local`, `pass-${stamp}`)
const other: Session = await api.register(`smoke-other-${stamp}@stride.local`, `pass-${stamp}`)
check(user.userId.length > 0, 'регистрация и вход')
check((await api.refresh(user)).userId === user.userId, 'обновление сессии')

let loginFailed = false
try {
  await api.login(`smoke-${stamp}@stride.local`, 'wrong-password')
} catch {
  loginFailed = true
}
check(loginFailed, 'неверный пароль отклонён')

const a = new StrideDB(`smoke-a-${stamp}`)
const b = new StrideDB(`smoke-b-${stamp}`)
await Promise.all([a.open(), b.open()])

await a.habits.put(habit('h1', 'Чтение'))
await a.checkins.put({ id: 'h1:2026-11-17', habitId: 'h1', date: '2026-11-17', status: 'done' })
const r1 = await syncOnce(a, api, user)
check(r1.pushed === 2 && (await a._outbox.count()) === 0, `устройство A отправило 2 записи (${JSON.stringify(r1)})`)

const r2 = await syncOnce(b, api, user)
check((await b.habits.get('h1'))?.title === 'Чтение' && (await b.checkins.count()) === 1, `устройство B получило данные (${JSON.stringify(r2)})`)

await a.habits.put(habit('h1', 'Чтение A'))
await new Promise((r) => setTimeout(r, 5))
await b.habits.put(habit('h1', 'Чтение B'))
await syncOnce(a, api, user)
await syncOnce(b, api, user)
await syncOnce(a, api, user)
check((await a.habits.get('h1'))?.title === 'Чтение B' && (await b.habits.get('h1'))?.title === 'Чтение B', 'конфликт: побеждает более поздняя правка на обоих')

await b.checkins.delete('h1:2026-11-17')
await syncOnce(b, api, user)
await syncOnce(a, api, user)
check((await a.checkins.count()) === 0, 'удаление дошло до другого устройства')

// Старая версия не перезаписывает новую (правило сервера).
const id = await remoteId(user.userId, 'habits', 'h1')
const stale = await api.put(user, { id, tbl: 'habits', rid: 'h1', data: habit('h1', 'Старьё'), deleted: false, clientUpdatedAt: 1 })
check(stale === false, 'сервер отклонил устаревшую версию')

// Чужой пользователь не видит записей и не может их перезаписать.
const foreign = await api.pull(other, '', '', 200)
check(foreign.length === 0, 'чужие записи не видны')
let hijack = true
try {
  hijack = await api.put(other, { id, tbl: 'habits', rid: 'h1', data: habit('h1', 'Взлом'), deleted: false, clientUpdatedAt: Date.now() })
} catch {
  hijack = false
}
await syncOnce(a, api, user)
check(!hijack && (await a.habits.get('h1'))?.title === 'Чтение B', 'чужой пользователь не перезаписал запись')

// Объём: год отметок не упирается в лимит частоты сервера (пачки по 50).
await a.checkins.bulkPut(Array.from({ length: 120 }, (_, i) => ({ id: `h1:2026-07-${String(i).padStart(3, '0')}`, habitId: 'h1', date: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`, status: 'done' as const })).map((c, i) => ({ ...c, habitId: `h${i}` })))
const bulk = await syncOnce(a, api, user)
check(bulk.pushed === 120 && bulk.rejected === 0, `120 записей одной синхронизацией (${JSON.stringify(bulk)})`)
const bulkB = await syncOnce(b, api, user)
// applied может быть больше на «эхо» собственной прошлой отправки (курсор ставится после подкачки) — проверяем итог.
check((await b.checkins.count()) === 120, `второе устройство получило 120 отметок (${JSON.stringify(bulkB)})`)

// Удаление аккаунта: пользователь и его записи (каскадом) исчезают с сервера; заодно смоук убирает за собой.
await api.deleteAccount(user)
await api.deleteAccount(other)
let gone = false
try {
  await api.login(`smoke-${stamp}@stride.local`, `pass-${stamp}`)
} catch {
  gone = true
}
check(gone, 'аккаунт удалён — войти больше нельзя')

await Promise.all([a.delete(), b.delete()])
console.log(failures === 0 ? 'СИНХРОНИЗАЦИЯ: ВСЁ В ПОРЯДКЕ' : `СИНХРОНИЗАЦИЯ: ОШИБОК ${failures}`)
process.exit(failures === 0 ? 0 : 1)
