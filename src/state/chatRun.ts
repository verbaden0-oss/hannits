/**
 * src/state/chatRun.ts — один ответ Наставника «в работе». Живёт вне экрана:
 * чат можно закрыть, ответ всё равно допишется в свою сессию.
 */

import { create } from 'zustand'
import { ru } from '../content/ru'
import type { CoachChatTurnParams } from '../db/coach'
import { useCoachAgentStore } from './coachAgent'
import { useCoachAiStore } from './coachAi'
import { useCoachMemoryStore, type StoredChatTurn } from './coachMemory'
import { useSyncStore } from './sync'
import { useTherapyStore } from './therapy'
import { useUiStore } from './ui'
import { useAppLockStore } from './appLock'
import { notifyBackgroundCoachReply, startNativeBackgroundWork } from './nativeBackgroundTask'

interface ChatRunState {
  sending: boolean
  /** Уже пришедшая часть ответа. */
  text: string
  /** В какую сессию придёт ответ; null — реплика ещё сохраняется. */
  sessionId: string | null
  /** Ответ показал признаки кризиса: чат должен открыть карточку помощи. */
  crisis: boolean
  clearCrisis(): void
}

export const useChatRunStore = create<ChatRunState>()((set) => ({
  sending: false,
  text: '',
  sessionId: null,
  crisis: false,
  clearCrisis: () => set({ crisis: false }),
}))

export interface ChatRunInput {
  text: string
  token: string
  /** Реплика без личных записей: только из неё Наставник делает заметки памяти. */
  basicChat: boolean
  params: Omit<CoachChatTurnParams, 'message'>
  /** Реплика человека сохранена — поле ввода можно очистить. */
  onStored?: () => void
}

let watchers = 0
let sequence = 1

/** Открытый чат сообщает, что человек видит ответ; иначе о нём скажет всплывающая строка. */
export function watchChatRun(): () => void {
  watchers++
  let released = false
  return () => {
    if (released) return
    released = true
    watchers--
  }
}

function isRateLimited(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const { status, code } = error as { status?: unknown; code?: unknown }
  return status === 429 || code === 'coach-rate-limited'
}

const currentSession = () => useSyncStore.getState().session

export async function sendChatMessage({ text, token, basicChat, params, onStored }: ChatRunInput): Promise<void> {
  if (useChatRunStore.getState().sending) return
  const bgWork = startNativeBackgroundWork()
  const controller = new AbortController()
  // Сверяем аккаунт, а не ключ: сервер обновляет ключ при каждом запуске, ответ от этого теряться не должен.
  const owner = currentSession()?.userId ?? null
  const isStale = () => controller.signal.aborted || owner === null || currentSession()?.userId !== owner
  useChatRunStore.setState({ sending: true, text: '', sessionId: null, crisis: false })
  // Вышли или сменили аккаунт — чужой ответ не нужен.
  const stopWatchingAccount = useSyncStore.subscribe(() => {
    if (currentSession()?.userId !== owner) controller.abort()
  })
  const toast = (message: string) => useUiStore.getState().toast(message)

  try {
    await useTherapyStore.getState().appendTurn({ id: `u-${Date.now()}-${sequence++}`, role: 'user', text, basicChat })
    if (isStale()) return
    const sessionId = useTherapyStore.getState().activeSessionId
    useChatRunStore.setState({ sessionId })
    onStored?.()

    const reply = await useCoachAiStore.getState().streamChatTurn(
      { ...params, message: text },
      currentSession()?.token ?? token,
      (delta, reset) => {
        if (!controller.signal.aborted) useChatRunStore.setState((s) => ({ text: reset ? delta : s.text + delta }))
      },
      controller.signal,
    )
    if (isStale()) return
    if (reply?.crisis) {
      useChatRunStore.setState({ crisis: true })
      if (bgWork.isInBackground()) {
        void notifyBackgroundCoachReply(ru.coachAi.chat.answerReady)
      } else if (watchers === 0) {
        toast(ru.coachAi.chat.answerReady)
      }
      return
    }
    if (!reply?.reply) {
      toast(ru.coachAi.chat.error)
      return
    }

    // Из личных записей новые заметки памяти не создаём.
    const basicAnswer = basicChat && !reply.sources?.length
    let savedNotes: NonNullable<StoredChatTurn['savedNotes']> = []
    if (basicAnswer && reply.memoryUpdates?.length) {
      savedNotes = useCoachMemoryStore.getState().applyMemoryUpdates(reply.memoryUpdates).map((u) => ({ id: u.id, text: u.text }))
    } else if (basicAnswer && reply.memoryNote) {
      const noteId = useCoachMemoryStore.getState().addNote(reply.memoryNote.category, reply.memoryNote.text, 'chat')
      if (noteId) savedNotes = [{ id: noteId, text: reply.memoryNote.text }]
    }

    const turn = sequence++
    const stamp = Date.now()
    await useTherapyStore.getState().appendTurn(
      {
        id: `a-${stamp}-${turn}`,
        role: 'assistant',
        text: reply.reply,
        basicChat: basicAnswer,
        ...(reply.sources?.length ? { sources: reply.sources } : {}),
        proposals: (reply.proposals ?? []).map((p, i) => ({ ...p, id: `ai-${stamp}-${turn}-${i}` })),
        widgets: Array.isArray(reply.widgets) ? reply.widgets : undefined,
        savedNotes,
      },
      sessionId ?? undefined,
    )
    if (bgWork.isInBackground()) {
      // Вход защищён Face ID — не показываем текст ответа на заблокированном экране.
      void notifyBackgroundCoachReply(useAppLockStore.getState().enabled ? '' : reply.reply)
    } else if (watchers === 0) {
      toast(ru.coachAi.chat.answerReady)
    }
    if (reply.followUp) {
      useCoachAgentStore.getState().recordLocalFollowUp(reply.followUp, !basicAnswer || Boolean(params.clinicalContext))
    }
  } catch (error: unknown) {
    if (!controller.signal.aborted) toast(isRateLimited(error) ? ru.coachAi.chat.rateLimited : ru.coachAi.chat.error)
  } finally {
    bgWork.finish()
    stopWatchingAccount()
    useChatRunStore.setState({ sending: false, text: '' })
  }
}