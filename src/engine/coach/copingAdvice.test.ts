import { describe, expect, it } from 'vitest'
import { generateCopingAdvice } from './copingAdvice'
import { ru } from '../../content/ru'

describe('generateCopingAdvice (чистый движок подсказок для Coping-карт)', () => {
  const baseCard = {
    title: 'Триггер казино',
    trigger: 'Усталость после работы',
    thought: 'Лучше отдохнуть, чем бездумно слить всё',
    action: 'Сделать 3 глубоких вдоха и выпить воды',
  }

  it('определяет триггер вечерней усталости по времени или тексту', () => {
    const resNight = generateCopingAdvice({
      card: { ...baseCard, title: 'Усталость', trigger: 'Сил нет' },
      lexicon: ru.coachAi.copingAdvice,
      nowHour: 23,
    })
    expect(resNight.tips.length).toBeGreaterThanOrEqual(1)
    expect(resNight.tips[0]).toContain('вечерние часы')
  })

  it('определяет импульс/азарт/тягу', () => {
    const resUrge = generateCopingAdvice({
      card: { ...baseCard, title: 'Тяга к игре', trigger: 'Импульс зайти в казино' },
      lexicon: ru.coachAi.copingAdvice,
      nowHour: 14,
    })
    expect(resUrge.tips[0]).toContain('Острый пик импульса')
  })

  it('подтягивает релевантную заметку из памяти ИИ', () => {
    const resWithNote = generateCopingAdvice({
      card: baseCard,
      lexicon: ru.coachAi.copingAdvice,
      notes: [
        { category: 'methods', text: 'Помогает умыться холодной водой и выйти на балкон' },
      ],
      nowHour: 15,
    })
    expect(resWithNote.tips.length).toBe(2)
    expect(resWithNote.tips[1]).toContain('Помогает умыться холодной водой')
  })

  it('использует контекст выполненных привычек, если нет заметок', () => {
    const resHabits = generateCopingAdvice({
      card: { ...baseCard, title: 'Скука', trigger: 'Не знаю чем заняться' },
      lexicon: ru.coachAi.copingAdvice,
      todayHabitsDone: 3,
      nowHour: 14,
    })
    expect(resHabits.tips[1]).toContain('выполнено привычек: 3')
  })

  it('использует дефолтное предложение обсудить с Наставником при пустом контексте', () => {
    const resEmpty = generateCopingAdvice({
      card: { title: 'План Б', trigger: 'Непредвиденное событие', thought: 'Спокойствие', action: 'Пауза' },
      lexicon: ru.coachAi.copingAdvice,
      nowHour: 12,
    })
    expect(resEmpty.tips.length).toBe(2)
    expect(resEmpty.tips[1]).toContain('Обсудить с Наставником')
  })
})
