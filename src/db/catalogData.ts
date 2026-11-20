/**
 * Каталог из JSON, проверенный при загрузке. Отдельный модуль — приложение грузит его
 * динамически (только при первом запуске и в поиске), чтобы ~100 КБ не висели в стартовом бандле.
 */

import catalogData from './catalog.json'
import type { CatalogItem, Category } from './types'

const CATEGORIES: readonly Category[] = [
  'health',
  'sleep',
  'mind',
  'learning',
  'creativity',
  'productivity',
  'finance',
  'relationships',
  'calm',
  'home',
]

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isCatalogItem(value: unknown): value is CatalogItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    isString(item.id) &&
    isString(item.title) &&
    isString(item.category) &&
    (CATEGORIES as readonly string[]).includes(item.category) &&
    isString(item.icon) &&
    isString(item.mini) &&
    isString(item.full) &&
    typeof item.difficulty === 'number' &&
    item.difficulty >= 1 &&
    item.difficulty <= 5 &&
    isString(item.identity) &&
    Array.isArray(item.anchors) &&
    item.anchors.every(isString) &&
    Array.isArray(item.tips) &&
    item.tips.every(isString) &&
    Array.isArray(item.progression) &&
    item.progression.every(isString)
  )
}

/** Проверка каталога: без дублей id, все записи валидны. */
function validateCatalog(items: CatalogItem[]): void {
  const ids = new Set<string>()
  for (const item of items) {
    // Ошибки сборки каталога — для разработчика (файл в бандле), не тексты интерфейса.
    if (ids.has(item.id)) throw new Error(`catalog.json: duplicate id "${item.id}"`)
    ids.add(item.id)
  }
}

function loadCatalog(): CatalogItem[] {
  const raw: unknown = catalogData
  if (!Array.isArray(raw)) throw new Error('catalog.json: expected an array')
  const items = raw.filter(isCatalogItem)
  if (items.length !== raw.length) throw new Error('catalog.json: some records have an invalid shape')
  validateCatalog(items)
  return items
}

/** Каталог, готовый к использованию (поиск, конструктор, первая загрузка в базу). */
export const catalogItems: readonly CatalogItem[] = loadCatalog()
