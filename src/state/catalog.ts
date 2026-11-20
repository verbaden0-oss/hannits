import { useEffect, useState } from 'react'
import type { CatalogItem, Category } from '../db/types'

export const CATEGORY_ORDER: readonly Category[] = [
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

export { categoryColor } from '../db/categoryColors'

let cache: Promise<readonly CatalogItem[]> | null = null

/** Каталог грузится отдельным чанком один раз и кэшируется. */
export function loadCatalog(): Promise<readonly CatalogItem[]> {
  cache ??= import('../db/catalogData').then((m) => m.catalogItems)
  return cache
}

/** Каталог для экранов; пустой массив, пока чанк грузится (доли секунды). */
export function useCatalog(): readonly CatalogItem[] {
  const [items, setItems] = useState<readonly CatalogItem[]>([])
  useEffect(() => {
    let alive = true
    void loadCatalog().then((list) => {
      if (alive) setItems(list)
    })
    return () => {
      alive = false
    }
  }, [])
  return items
}

/** Поиск по названию, мини-версии и идентичности; категория — фильтр. Лёгкие сначала. */
export function searchCatalog(items: readonly CatalogItem[], query: string, category: Category | 'all'): CatalogItem[] {
  const q = query.trim().toLowerCase()
  return items
    .filter((item) => category === 'all' || item.category === category)
    .filter(
      (item) =>
        q.length === 0 ||
        item.title.toLowerCase().includes(q) ||
        item.mini.toLowerCase().includes(q) ||
        item.identity.toLowerCase().includes(q),
    )
    .sort((a, b) => a.difficulty - b.difficulty)
}
