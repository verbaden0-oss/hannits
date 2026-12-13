import { createContext, useCallback, useContext, useEffect, useRef, type MutableRefObject, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

/**
 * «Назад»: если в истории приложения есть предыдущий экран — шаг назад (анимация «назад»),
 * иначе (открыли ссылку напрямую) — на запасной маршрут, не уходя из приложения.
 */
export function useGoBack(fallback: string): () => void {
  const navigate = useNavigate()
  return useCallback(() => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }, [navigate, fallback])
}

/** Событие «повторное касание активной вкладки» — экран вкладки прокручивается наверх. */
export const SCROLL_TOP_EVENT = 'stride:scroll-top'

/** Событие «открыть общую шторку создания» — её ловит каркас приложения. */
export const OPEN_ADD_EVENT = 'stride:open-add'

/** Что создать сразу: задачу на конкретный день или цель. */
export interface AddSheetOptions {
  create?: 'task' | 'goal'
  /** Дата новой задачи (YYYY-MM-DD); без неё «План» подставит сегодня. */
  date?: string
}

export function openAddSheet(options: AddSheetOptions = {}): void {
  window.dispatchEvent(new CustomEvent<AddSheetOptions>(OPEN_ADD_EVENT, { detail: options }))
}

/** Событие «открыть глобальную шторку Чата с Наставником» — её ловит каркас приложения. */
export const OPEN_CHAT_EVENT = 'stride:open-chat'

export interface ChatThoughtContext {
  id: string
  date: string
  situation: string
  automaticThought: string
  emotions: string
  evidenceFor?: string
  evidenceAgainst?: string
  balancedThought?: string
  distortions?: string[]
}

import type { TherapySessionMode } from '../db/types'

/** Вопрос из прошлого разговора, с которым открывают чат. */
export interface ChatOpenLoop {
  id: string
  question: string
  daysAgo: number
  /** Вопрос из личных записей: без согласия на заметки на сервер не уходит. */
  private: boolean
}

export interface ChatSheetOptions {
  prompt?: string | null
  thoughtContext?: ChatThoughtContext | null
  mode?: TherapySessionMode | null
  openLoop?: ChatOpenLoop | null
}

export function openChatSheet(options: ChatSheetOptions = {}): void {
  window.dispatchEvent(new CustomEvent<ChatSheetOptions>(OPEN_CHAT_EVENT, { detail: options }))
}

/** Память прокрутки вкладок на время сессии (без хранилища: это не данные пользователя). */
const scrollMemory = new Map<string, number>()

export function savedScroll(key: string): number {
  return scrollMemory.get(key) ?? 0
}

export function rememberScroll(key: string, top: number): void {
  scrollMemory.set(key, top)
}

/**
 * Обработчик свайпа от левого края для текущего экрана:
 * undefined — обычный шаг назад по маршруту; null — свайп выключен; функция — свой «назад» (шаг мастера).
 */
export type SwipeBackHandler = (() => void) | null | undefined

const SwipeBackContext = createContext<MutableRefObject<SwipeBackHandler> | null>(null)

export function SwipeBackProvider({ handler, children }: { handler: MutableRefObject<SwipeBackHandler>; children: ReactNode }) {
  return <SwipeBackContext.Provider value={handler}>{children}</SwipeBackContext.Provider>
}

/** Экран задаёт свой «назад» для свайпа; при размонтировании возвращается обычное поведение. */
export function useSwipeBack(handler: SwipeBackHandler): void {
  const ref = useContext(SwipeBackContext)
  const latest = useRef(handler)
  latest.current = handler
  useEffect(() => {
    if (!ref) return
    ref.current = latest.current === undefined ? undefined : latest.current === null ? null : () => latest.current?.()
    return () => {
      ref.current = undefined
    }
  }, [ref, handler === null, handler === undefined])
}
