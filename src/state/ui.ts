import { create } from 'zustand'

export interface ToastAction {
  label: string
  run: () => void
}

export interface ToastItem {
  id: number
  message: string
  /** Кнопка в тосте, например «Отменить» после архива. */
  action?: ToastAction
}

interface UiState {
  toasts: ToastItem[]
  /** Счётчик конфетти: растёт — экран запускает вспышку. */
  confetti: number
  /** Черновик дневной отметки: не теряется при переходе между вкладками до сохранения. */
  reflectionDraft: { date: string; text: string; mood?: number; energy?: number; stress?: number } | null
  /** Показать тост; экран сам снимает его по id. */
  toast(message: string, action?: ToastAction): void
  dismiss(id: number): void
  celebrate(): void
  setReflectionDraft(
    date: string,
    text: string,
    scores?: { mood?: number; energy?: number; stress?: number },
  ): void
  clearReflectionDraft(date: string): void
}

let nextId = 1

export const useUiStore = create<UiState>()((set, get) => ({
  toasts: [],
  confetti: 0,
  reflectionDraft: null,
  toast(message, action) {
    const existing = get().toasts
    if (!action && existing.some((t) => t.message === message)) return
    const id = nextId++
    const base = action ? existing.filter((t) => t.message !== message) : existing
    set({ toasts: [...base, { id, message, action }] })
  },
  dismiss(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) })
  },
  celebrate() {
    set({ confetti: get().confetti + 1 })
  },
  setReflectionDraft(date, text, scores) {
    const previous = get().reflectionDraft
    set({
      reflectionDraft: {
        date,
        text,
        ...(previous?.date === date ? {
          ...(previous.mood !== undefined ? { mood: previous.mood } : {}),
          ...(previous.energy !== undefined ? { energy: previous.energy } : {}),
          ...(previous.stress !== undefined ? { stress: previous.stress } : {}),
        } : {}),
        ...scores,
      },
    })
  },
  clearReflectionDraft(date) {
    if (get().reflectionDraft?.date === date) set({ reflectionDraft: null })
  },
}))
