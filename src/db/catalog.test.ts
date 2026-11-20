import { describe, expect, it } from 'vitest'
import raw from './catalog.json'
import { catalogItems } from './catalogData'

describe('каталог привычек (задачи 19–20)', () => {
  it('150 записей, 10 категорий по 15', () => {
    expect(catalogItems.length).toBe(150)
    const byCategory = new Map<string, number>()
    for (const item of catalogItems) {
      byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + 1)
    }
    expect(byCategory.size).toBe(10)
    for (const [, count] of byCategory) expect(count).toBe(15)
  })

  it('id уникальны', () => {
    const ids = new Set(catalogItems.map((i) => i.id))
    expect(ids.size).toBe(catalogItems.length)
  })

  it('все поля заполнены, сложность 1–5, у каждого 4 уровня прогрессии', () => {
    for (const item of catalogItems) {
      expect(item.title.trim().length).toBeGreaterThan(0)
      expect(item.icon.trim().length).toBeGreaterThan(0)
      expect(item.mini.trim().length).toBeGreaterThan(0)
      expect(item.full.trim().length).toBeGreaterThan(0)
      expect(item.identity.trim().length).toBeGreaterThan(0)
      expect(item.difficulty).toBeGreaterThanOrEqual(1)
      expect(item.difficulty).toBeLessThanOrEqual(5)
      expect(item.anchors.length).toBeGreaterThanOrEqual(2)
      expect(item.tips.length).toBeGreaterThanOrEqual(2)
      expect(item.progression.length).toBe(4)
    }
  })

  it('валидация в seed пропускает весь JSON без потерь', () => {
    expect(catalogItems.length).toBe(raw.length)
  })
})
