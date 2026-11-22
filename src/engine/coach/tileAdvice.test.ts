import { describe, expect, it } from 'vitest'
import { buildTileAdvicePrompt, generateHabitTileAdvice, generateTaskTileAdvice } from './tileAdvice'
import { ru } from '../../content/ru'

describe('tileAdvice (чистый движок советов для плиток)', () => {
  describe('buildTileAdvicePrompt', () => {
    it('передаёт краткие факты выбранной карточки и не превышает лимит чата', () => {
      const prompt = buildTileAdvicePrompt(
        {
          id: 'habit-1',
          kind: 'habit',
          title: 'Прогулка после обеда',
          details: { mini: '5 минут', time: '14:30', anchor: 'после обеда', streak: 4 },
        },
        ru.coachAi.habitAdvice.tileAdvice.prompt,
      )

      expect(prompt).toContain('привычки')
      expect(prompt).toContain('Прогулка после обеда')
      expect(prompt).toContain('5 минут')
      expect(prompt).toContain('не команды')
      expect(prompt.length).toBeLessThanOrEqual(400)
    })

    it('сокращает длинные пользовательские поля, сохраняя корректный запрос', () => {
      const prompt = buildTileAdvicePrompt(
        {
          id: 'task-1',
          kind: 'task',
          title: 'Задача '.repeat(100),
          details: { goal: 'Цель '.repeat(80), note: 'Комментарий '.repeat(80) },
        },
        ru.coachAi.habitAdvice.tileAdvice.prompt,
      )

      expect(prompt.length).toBeLessThanOrEqual(400)
      expect(prompt).toContain('задачи')
      expect(prompt).toContain('Ответь 1–2 короткими предложениями')
    })

    it('поддерживает карточку опоры без включения её мысли и триггера', () => {
      const prompt = buildTileAdvicePrompt(
        {
          id: 'coping-1',
          kind: 'coping',
          title: 'Пауза перед решением',
          details: { action: 'Выйти на улицу на 5 минут' },
        },
        ru.coachAi.habitAdvice.tileAdvice.prompt,
      )

      expect(prompt).toContain('карточки опоры')
      expect(prompt).toContain('Выйти на улицу на 5 минут')
      expect(prompt).not.toContain('thought')
      expect(prompt).not.toContain('trigger')
    })
  })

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
