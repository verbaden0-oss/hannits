import { describe, expect, it } from 'vitest'
import { generateHabitTileAdvice, generateTaskTileAdvice } from './tileAdvice'
import { ru } from '../../content/ru'

describe('tileAdvice (чистый движок советов для плиток)', () => {
  describe('generateHabitTileAdvice', () => {
    it('предпочитает подсказку по мини-версии, если она заполнена', () => {
      const res = generateHabitTileAdvice({
        habit: { title: 'Зарядка', mini: '5 отжиманий', anchor: 'После кофе' },
        streak: 5,
        lexicon: ru.coachAi.habitAdvice,
      })
      expect(res.advice).toContain('5 отжиманий')
      expect(res.discussPrompt).toContain('Зарядка')
    })

    it('использует якорь, если нет мини-версии', () => {
      const res = generateHabitTileAdvice({
        habit: { title: 'Чтение', anchor: 'После ужина' },
        streak: 1,
        lexicon: ru.coachAi.habitAdvice,
      })
      expect(res.advice).toContain('После ужина')
    })

    it('отмечает серию >= 3, если нет якоря и мини', () => {
      const res = generateHabitTileAdvice({
        habit: { title: 'Медитация' },
        streak: 7,
        lexicon: ru.coachAi.habitAdvice,
      })
      expect(res.advice).toContain('7 подряд')
    })

    it('возвращает базовое правило КПТ, если данных мало', () => {
      const res = generateHabitTileAdvice({
        habit: { title: 'Прогулка' },
        streak: 0,
        lexicon: ru.coachAi.habitAdvice,
      })
      expect(res.advice).toContain('Правило 2 минут')
    })
  })

  describe('generateTaskTileAdvice', () => {
    it('дает совет по разгрузке для просроченной задачи', () => {
      const res = generateTaskTileAdvice({
        task: { title: 'Отправить отчёт' },
        overdue: true,
        lexicon: ru.coachAi.taskAdvice,
      })
      expect(res.advice).toContain('Задача зависла')
      expect(res.discussPrompt).toContain('Отправить отчёт')
    })

    it('дает совет для длительной задачи (> 25 мин)', () => {
      const res = generateTaskTileAdvice({
        task: { title: 'Генеральная уборка', durationMin: 60 },
        overdue: false,
        lexicon: ru.coachAi.taskAdvice,
      })
      expect(res.advice).toContain('60 мин')
    })

    it('дает совет по времени запланированной задачи', () => {
      const res = generateTaskTileAdvice({
        task: { title: 'Созвон', time: '14:30' },
        overdue: false,
        lexicon: ru.coachAi.taskAdvice,
      })
      expect(res.advice).toContain('14:30')
    })

    it('возвращает совет первого шага по умолчанию', () => {
      const res = generateTaskTileAdvice({
        task: { title: 'Купить хлеб' },
        overdue: false,
        lexicon: ru.coachAi.taskAdvice,
      })
      expect(res.advice).toContain('Правило первого шага')
    })
  })
})
