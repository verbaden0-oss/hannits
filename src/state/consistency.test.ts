/** Быстрые действия подряд и обновление ключа входа не должны терять данные. */
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Habit, Task } from '../db/types'
import type { Session } from '../db/sync/api'
import { addDays, today } from '../engine/dates'

const server = vi.hoisted(() => ({ syncOnce: vi.fn(), refresh: vi.fn(), getCoachSettings: vi.fn(), fetchCoachMonthly: vi.fn() }))

vi.mock('../db/sync/run', async (original) => ({ ...(await original<typeof import('../db/sync/run')>()), syncOnce: server.syncOnce }))
vi.mock('../db/sync/api', async (original) => ({
  ...(await original<typeof import('../db/sync/api')>()),
  createPocketBaseApi: () => ({ refresh: server.refresh }),
}))
vi.mock('../db/coach', async (original) => ({ ...(await original<typeof import('../db/coach')>()), getCoachSettings: server.getCoachSettings, fetchCoachMonthly: server.fetchCoachMonthly }))

import { db } from '../db/schema'
import { useChatRunStore, sendChatMessage } from './chatRun'
import { useCoachAiStore } from './coachAi'
import { refreshDay, useDayStore } from './day'
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useProfileStore } from './profile'
import { defaultRecoveryPlan, useRecoveryStore } from './recovery'
import { syncLatest, useSyncStore } from './sync'
import { useTaskStore } from './tasks'
import { useTherapyStore } from './therapy'
import { useUiStore } from './ui'

const settings = { enabled: true, push: false, tone: 'direct' as const, notesAvailable: false, notesConsentAt: null, personaMap: false }
const session: Session = { token: 'old-key', userId: 'me', email: 'me@example.test' }

function task(id: string, repeat: Task['repeat'] = 'none'): Task {
  return {
    id, title: id, note: null, date: today(), time: null, durationMin: null, priority: 2, status: 'open', completedAt: null,
    goalId: null, habitId: null, skillId: null, practiceKey: null, repeat, seriesId: null, remind: false, sortOrder: 0, createdAt: today(),
  }
}

function habit(id: string, createdAt: string): Habit {
  return {
    id, catalogId: null, title: id, mini: 'мини', full: 'цель', anchor: null, days: [1, 2, 3, 4, 5, 6, 7], time: null, color: 'blue', icon: 'sun',
    level: 0, progression: ['мини', 'цель'], identity: null, place: null, fallback: null, allowance: null, contractSigned: null,
    createdAt, levelChangedAt: null, archived: false,
  }
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  server.syncOnce.mockReset().mockResolvedValue({ pulled: 0, applied: 0, pushed: 0, rejected: 0 })
  server.refresh.mockReset().mockImplementation(async (s: Session) => ({ ...s, token: 'new-key' }))
  server.getCoachSettings.mockReset().mockResolvedValue(settings)
  useUiStore.setState({ toast: vi.fn(), celebrate: vi.fn() })
})

describe('быстрые действия подряд', () => {
  it('два шага цели, отмеченные сразу, сохраняются оба', async () => {
    const store = useGoalStore.getState()
    const id = await store.add({ title: 'Цель' }, ['Первый', 'Второй'])
    const [a, b] = useGoalStore.getState().goals[0].milestones
    await Promise.all([store.toggleMilestone(id, a.id), store.toggleMilestone(id, b.id)])
    expect((await db.goals.get(id))?.milestones.map((m) => m.done)).toEqual([true, true])
    expect(useGoalStore.getState().goals[0].milestones.map((m) => m.done)).toEqual([true, true])
  })

  it('две правки плана «Опоры» не затирают друг друга', async () => {
    await db.recoveryPlan.put(defaultRecoveryPlan)
    useRecoveryStore.setState({ plan: defaultRecoveryPlan })
    const { update, addRelapse } = useRecoveryStore.getState()
    await Promise.all([update({ values: ['Семья'] }), update({ dailySpend: 100 }), addRelapse('2026-12-01'), addRelapse('2026-12-02')])
    const expected = { values: ['Семья'], dailySpend: 100, relapses: ['2026-12-01', '2026-12-02'] }
    expect(await db.recoveryPlan.get('me')).toMatchObject(expected)
    expect(useRecoveryStore.getState().plan).toMatchObject(expected)
  })

  it('повторяющаяся и обычная задачи, закрытые сразу, обе остаются закрытыми на экране', async () => {
    await db.tasks.bulkPut([task('повтор', 'daily'), task('обычная')])
    await useTaskStore.getState().load()
    await Promise.all([useTaskStore.getState().toggle('повтор'), useTaskStore.getState().toggle('обычная')])
    const shown = useTaskStore.getState().tasks
    expect(shown.find((t) => t.id === 'обычная')?.status).toBe('done')
    expect(shown.find((t) => t.id === 'повтор')?.status).toBe('done')
    expect(shown).toHaveLength(await db.tasks.count())
  })

  it('достижение выдаётся один раз и не стирает имя, сохранённое одновременно', async () => {
    await db.habits.put(habit('h', today()))
    await useProfileStore.getState().load()
    await db.checkins.put({ id: `h:${today()}`, habitId: 'h', date: today(), status: 'done' })
    await useHabitStore.getState().load()
    const { grantAchievements, update } = useProfileStore.getState()
    const [first, second] = await Promise.all([grantAchievements(), grantAchievements(), update({ name: 'Новое имя' })])
    expect(first.length).toBeGreaterThan(0)
    expect(second).toEqual([])
    expect(useUiStore.getState().toast).toHaveBeenCalledTimes(first.length)
    const saved = await db.profile.get('me')
    expect(saved?.name).toBe('Новое имя')
    expect(Object.keys(saved?.achievements ?? {})).toEqual(first)
  })
})

describe('расписание привычки', () => {
  it('переход на «N раз в неделю» сразу пересчитывает серию', async () => {
    const start = addDays(today(), -20)
    await db.habits.put(habit('h', start))
    await db.checkins.bulkPut(Array.from({ length: 21 }, (_, i) => addDays(start, i)).map((date) => ({ id: `h:${date}`, habitId: 'h', date, status: 'done' as const })))
    await useHabitStore.getState().load()
    expect(useHabitStore.getState().streaks.h.current).toBe(21)
    await useHabitStore.getState().update('h', { weeklyTarget: 1 })
    const shown = useHabitStore.getState().streaks.h.current
    await useHabitStore.getState().load()
    expect(shown).toBe(useHabitStore.getState().streaks.h.current)
    expect(shown).toBeLessThan(6)
  })
})

describe('обновление ключа входа', () => {
  const insights = { week: '2026-W50', cards: [] }

  it('новый ключ того же аккаунта не стирает выводы Наставника и не прерывает ответ', async () => {
    await useTherapyStore.getState().load()
    useSyncStore.setState({ session, status: 'idle' })
    await useCoachAiStore.getState().loadSettings(session.token)
    useCoachAiStore.setState({ insights })

    let finish: (value: { crisis: false; reply: string }) => void = () => undefined
    const streamChatTurn = vi.fn(() => new Promise<{ crisis: false; reply: string }>((resolve) => { finish = resolve }))
    const original = useCoachAiStore.getState().streamChatTurn
    useCoachAiStore.setState({ streamChatTurn })
    const sent = sendChatMessage({ text: 'Привет', token: session.token, basicChat: true, params: { history: [], brief: null, snapshot: null } })
    await vi.waitFor(() => expect(streamChatTurn).toHaveBeenCalled())

    await useSyncStore.getState().syncNow()
    expect(useSyncStore.getState().session?.token).toBe('new-key')
    expect(useCoachAiStore.getState().settings?.enabled).toBe(true)
    expect(useCoachAiStore.getState().insights).toEqual(insights)

    finish({ crisis: false, reply: 'Ответ пришёл' })
    await sent
    useCoachAiStore.setState({ streamChatTurn: original })
    expect(useChatRunStore.getState().sending).toBe(false)
    expect(useTherapyStore.getState().sessions[0].turns.map((t) => t.text)).toEqual(['Привет', 'Ответ пришёл'])
  })

  it('другой аккаунт по-прежнему не видит чужих выводов', async () => {
    useCoachAiStore.getState().reset()
    await useCoachAiStore.getState().loadSettings('first-account')
    useCoachAiStore.setState({ insights })
    await useCoachAiStore.getState().loadSettings('second-account')
    expect(useCoachAiStore.getState().insights).toBeNull()
  })
})

describe('беседы', () => {
  it('ответ для удалённой беседы не попадает в другую', async () => {
    await useTherapyStore.getState().load()
    const removed = await useTherapyStore.getState().startNewSession()
    await useTherapyStore.getState().deleteSession(removed)
    await useTherapyStore.getState().appendTurn({ id: 'a', role: 'assistant', text: 'Поздний ответ' }, removed)
    expect(useTherapyStore.getState().sessions.flatMap((s) => s.turns)).toEqual([])
  })
})
describe('смена дня', () => {
  afterEach(() => vi.useRealTimers())

  it('серии пересчитываются под новую дату, а после ошибки попытка повторяется', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 7, 22, 0) })
    useDayStore.setState({ date: today() })
    await db.habits.put(habit('h', today()))
    await db.checkins.put({ id: `h:${today()}`, habitId: 'h', date: today(), status: 'done' })
    await useHabitStore.getState().load()
    expect(useHabitStore.getState().streaks.h.paused).toBe(false)

    // Три дня спустя: один пропуск закрыт заморозкой, второй ставит серию на паузу.
    vi.setSystemTime(new Date(2026, 11, 10, 8, 0))
    const load = useHabitStore.getState().load
    useHabitStore.setState({ load: () => Promise.reject(new Error('busy')) })
    await refreshDay()
    expect(useDayStore.getState().date).toBe('2026-12-07')
    useHabitStore.setState({ load })
    await refreshDay()
    expect(useDayStore.getState().date).toBe('2026-12-10')
    expect(useHabitStore.getState().streaks.h.paused).toBe(true)
  })
})

describe('отправка изменений', () => {
  it('изменение во время синхронизации уходит следующим проходом сразу', async () => {
    useSyncStore.setState({ session, status: 'idle' })
    let release: () => void = () => undefined
    server.syncOnce.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve({ pulled: 0, applied: 0, pushed: 0, rejected: 0 }) }))
    const first = useSyncStore.getState().syncNow()
    await vi.waitFor(() => expect(server.syncOnce).toHaveBeenCalledTimes(1))
    const latest = syncLatest()
    release()
    await Promise.all([first, latest])
    expect(server.syncOnce).toHaveBeenCalledTimes(2)
  })

  it('неудачный запрос итога месяца не повторяется после каждой отметки', async () => {
    useCoachAiStore.getState().reset()
    useCoachAiStore.setState({ settings })
    server.fetchCoachMonthly.mockReset().mockResolvedValue(null)
    const brief = {} as Parameters<ReturnType<typeof useCoachAiStore.getState>['ensureMonthlySummary']>[1]
    for (let i = 0; i < 3; i++) await useCoachAiStore.getState().ensureMonthlySummary('2026-11', brief, 'key')
    expect(server.fetchCoachMonthly).toHaveBeenCalledTimes(1)
  })
})