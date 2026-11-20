/** Живой чек-лист цели навыка: «Через N недель я смогу…» (SPEC, шаг 4 конструктора). */

export interface GoalCheck {
  /** Есть действие — глагол в неопределённой форме (сыграть, говорить, пробежать). */
  action: boolean
  /** Есть мера — число или количественное слово. */
  measure: boolean
  /** Достаточно подробностей — от 4 слов. */
  detail: boolean
}

// Словарь эвристики языка цели — данные проверки, не тексты интерфейса.
// audit-allow: text-outside-ru — окончания глаголов для распознавания действия
const VERB_ENDINGS = ['ть', 'ться', 'ти', 'тись', 'чь', 'чься']
// audit-allow: text-outside-ru — количественные слова для распознавания меры
const MEASURE_WORDS = ['один', 'одну', 'два', 'две', 'три', 'четыре', 'пять', 'десять', 'сто', 'минут', 'час', 'страниц', 'песн', 'слов', 'километр', 'км', 'раз', 'без ошибок', 'целиком', 'полностью']

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .filter((w) => w.length > 0)
}

export function checkGoal(text: string): GoalCheck {
  const list = words(text)
  const lower = text.toLowerCase()
  return {
    action: list.some((w) => w.length > 3 && VERB_ENDINGS.some((end) => w.endsWith(end))),
    measure: /\d/.test(text) || MEASURE_WORDS.some((m) => lower.includes(m)),
    detail: list.length >= 4,
  }
}

/** Порог «грозит выгоранием», минут в неделю. [решение] ≥ 7 часов на старте. */
export const BURNOUT_MINUTES_PER_WEEK = 420

export function burnoutRisk(minutesPerSession: number, daysPerWeek: number): boolean {
  return minutesPerSession * daysPerWeek >= BURNOUT_MINUTES_PER_WEEK
}
