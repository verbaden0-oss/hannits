import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import type { CatalogItem, Category } from '../../db/types'
import { ru } from '../../content/ru'
import { Chip, HabitIcon, Icon } from '../../design/components'
import type { HabitGoalSeed } from '../../engine/creatorSuggestions'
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
  goalSeeds: readonly HabitGoalSeed[]
  onGoalSeed: (action: string) => void
}

/** Поиск по базе + категории; выбор в одно касание. */
export function CatalogPicker({ selectedId, onSelect, onCustom, limit = 40, searchLabel, goalSeeds, onGoalSeed }: CatalogPickerProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'all' | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [selectedGoalId, setSelectedGoalId] = useState('')
  const [catalogOpen, setCatalogOpen] = useState(false)
  const catalog = useCatalog()
  const items = useMemo(() => searchCatalog(catalog, query, category ?? 'all'), [catalog, query, category])
  const loading = catalog.length === 0
  const selectedGoalSeed = goalSeeds.find((seed) => seed.goalId === selectedGoalId)
  const recommendationCategory = category && category !== 'all' ? category : null
  const showRecommendations = !query.trim() && recommendationCategory !== null
  const visibleRecommendations = showAll ? items : items.slice(0, 3)
  const catalogVisible = goalSeeds.length === 0 || catalogOpen

  return (
    <div className="flex flex-col gap-2">
      {goalSeeds.length > 0 && (
        <section className="flex flex-col gap-1 rounded-card bg-fill p-1.5" aria-label={ru.habitBuilder.goalSeedTitle}>
          <div>
            <p className="text-body font-semibold">{ru.habitBuilder.goalSeedTitle}</p>
            <p className="text-caption text-label-secondary">{ru.habitBuilder.goalSeedHint}</p>
          </div>
          <select
            className="field bg-card"
            value={selectedGoalId}
            onChange={(event) => setSelectedGoalId(event.target.value)}
            aria-label={ru.habitBuilder.goalSeedSelect}
          >
            <option value="">{ru.habitBuilder.goalSeedSelect}</option>
            {goalSeeds.map((seed) => (
              <option key={seed.goalId} value={seed.goalId}>{seed.goalTitle}</option>
            ))}
          </select>
          {selectedGoalSeed && (
            <div className="flex flex-col gap-0.5 rounded-card bg-card p-1.5">
              <p className="text-caption font-semibold text-label-secondary">{ru.habitBuilder.goalSeedSource(selectedGoalSeed.goalTitle)}</p>
              <p className="text-body font-semibold">{selectedGoalSeed.action}</p>
              <p className="text-caption text-label-secondary">{ru.habitBuilder.goalSeedActionHint}</p>
              <button
                type="button"
                onClick={() => onGoalSeed(selectedGoalSeed.action)}
                className="touch self-start rounded-button bg-accent px-1.5 py-1 text-body font-semibold text-on-accent"
              >
                {ru.habitBuilder.useGoalSeed}
              </button>
            </div>
          )}
        </section>
      )}
      {goalSeeds.length > 0 && (
        <button
          type="button"
          className="touch self-start text-body font-medium text-accent"
          onClick={() => setCatalogOpen((open) => !open)}
          aria-expanded={catalogOpen}
        >
          {catalogOpen ? ru.habitBuilder.closeCatalog : ru.habitBuilder.openCatalog}
        </button>
      )}
      {onCustom && !catalogVisible && (
        <button
          type="button"
          onClick={() => onCustom(query.trim())}
          className="touch rounded-card border border-dashed border-accent p-2 text-left text-body text-accent"
        >
          {query.trim().length > 1 ? ru.habitBuilder.whatCustom(query.trim()) : ru.habitBuilder.createCustom}
        </button>
      )}
      {catalogVisible && (
        <>
      <label className="relative block">
        <span className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-label-secondary">
          <Icon icon={Search} size={18} />
        </span>
        <input
          className="field pl-5"
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setShowAll(false)
          }}
          placeholder={searchLabel ?? ru.habitBuilder.searchPlaceholder}
          aria-label={searchLabel ?? ru.common.search}
          enterKeyHint="search"
        />
      </label>

      <div className="no-scrollbar -mx-2 flex gap-1 overflow-x-auto px-2">
        {(['all', ...CATEGORY_ORDER] as const).map((c) => (
          <Chip
            key={c}
            selected={category === c}
            onClick={() => {
              setCategory(c)
              setShowAll(false)
            }}
            className="shrink-0 text-caption"
          >
            {ru.categories[c]}
          </Chip>
        ))}
      </div>

      {showRecommendations && recommendationCategory && !loading && (
        <section className="flex flex-col gap-1" aria-label={ru.habitBuilder.recommendationFor(ru.categories[recommendationCategory])}>
          <div className="px-1">
            <p className="text-body font-semibold">{ru.habitBuilder.recommendationFor(ru.categories[recommendationCategory])}</p>
            <p className="text-caption text-label-secondary">{ru.habitBuilder.recommendationHint}</p>
          </div>
          {visibleRecommendations.map((item) => {
            const selected = item.id === selectedId
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item)}
                aria-pressed={selected}
                aria-label={`${item.title}. ${item.mini}`}
                className={[
                  'touch flex min-h-[var(--stride-touch)] items-center gap-1.5 rounded-card border p-1.5 text-left',
                  selected ? 'border-accent bg-accent/10' : 'border-separator bg-card',
                ].join(' ')}
              >
                <HabitIcon name={item.icon} color={categoryColor(item.category)} size={36} />
                <span className="flex flex-1 flex-col">
                  <span className="text-body font-semibold">{item.title}</span>
                  <span className="text-caption text-label-secondary">{item.mini}</span>
                </span>
                {selected && <Icon icon={Check} className="text-accent" />}
              </button>
            )
          })}
          {items.length > 3 && (
            <button
              type="button"
              className="touch self-start px-1 text-body font-medium text-accent"
              onClick={() => setShowAll((value) => !value)}
              aria-expanded={showAll}
            >
              {showAll ? ru.habitBuilder.showFewerOptions : ru.habitBuilder.showAllOptions}
            </button>
          )}
        </section>
      )}

      {!loading && !query.trim() && category === null && (
        <p className="rounded-card bg-fill p-1.5 text-caption text-label-secondary">{ru.habitBuilder.focusPrompt}</p>
      )}

      {onCustom && (
        <button
          type="button"
          onClick={() => onCustom(query.trim())}
          className="touch rounded-card border border-dashed border-accent p-2 text-left text-body text-accent"
        >
          {query.trim().length > 1 ? ru.habitBuilder.whatCustom(query.trim()) : ru.habitBuilder.createCustom}
        </button>
      )}

      {!loading && items.length === 0 && query.trim() && <p className="px-1 text-body text-label-secondary">{ru.habitBuilder.nothingFound}</p>}
      {!showRecommendations && (category === 'all' || query.trim().length > 0) && items.length > 0 && (
        <ul className="flex flex-col overflow-hidden rounded-card bg-card">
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
      )}
        </>
      )}
    </div>
  )
}
