import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import type { CatalogItem, Category } from '../../db/types'
import { ru } from '../../content/ru'
import { Chip, HabitIcon, Icon } from '../../design/components'
import { CATEGORY_ORDER, categoryColor, searchCatalog, useCatalog } from '../../state/catalog'

export interface CatalogPickerProps {
  selectedId: string | null
  onSelect: (item: CatalogItem) => void
  /** Показать строку «Своя привычка: …» по введённому тексту. */
  onCustom?: (title: string) => void
  /** Сколько показывать без поиска. */
  limit?: number
  /** Подсказка в поле поиска (по умолчанию — примеры привычек). */
  searchLabel?: string
}

/** Поиск по базе + категории; выбор в одно касание. */
export function CatalogPicker({ selectedId, onSelect, onCustom, limit = 40, searchLabel }: CatalogPickerProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const catalog = useCatalog()
  const items = useMemo(() => searchCatalog(catalog, query, category), [catalog, query, category])
  const loading = catalog.length === 0

  return (
    <div className="flex flex-col gap-2">
      <label className="relative block">
        <span className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-label-secondary">
          <Icon icon={Search} size={18} />
        </span>
        <input
          className="field pl-5"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={searchLabel ?? ru.habitBuilder.searchPlaceholder}
          aria-label={searchLabel ?? ru.common.search}
          enterKeyHint="search"
        />
      </label>

      <div className="no-scrollbar -mx-2 flex gap-1 overflow-x-auto px-2">
        {(['all', ...CATEGORY_ORDER] as const).map((c) => (
          <Chip key={c} selected={category === c} onClick={() => setCategory(c)} className="shrink-0 text-caption">
            {ru.categories[c]}
          </Chip>
        ))}
      </div>

      {onCustom && query.trim().length > 1 && (
        <button
          type="button"
          onClick={() => onCustom(query.trim())}
          className="touch rounded-card border border-dashed border-accent p-2 text-left text-body text-accent"
        >
          {ru.habitBuilder.whatCustom(query.trim())}
        </button>
      )}

      {!loading && items.length === 0 && <p className="px-1 text-body text-label-secondary">{ru.habitBuilder.nothingFound}</p>}
      <ul className={['flex flex-col overflow-hidden rounded-card bg-card', items.length === 0 ? 'hidden' : ''].join(' ')}>
        {items.slice(0, query ? 80 : limit).map((item, i) => {
          const selected = item.id === selectedId
          return (
            <li key={item.id} className={i > 0 ? 'row-separator-icon' : ''}>
              <button
                type="button"
                onClick={() => onSelect(item)}
                aria-pressed={selected}
                aria-label={`${item.title}. ${item.mini}`}
                className="touch flex w-full items-center gap-2 px-2 py-1.5 text-left"
              >
                <HabitIcon name={item.icon} color={categoryColor(item.category)} size={36} />
                <span className="flex flex-1 flex-col">
                  <span className="text-body font-medium">{item.title}</span>
                  <span className="text-caption text-label-secondary">{item.mini}</span>
                </span>
                {selected && <Icon icon={Check} className="text-accent" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
