import { Link } from 'react-router-dom'
import { ru } from '../../content/ru'
import type { CoachSource } from '../../db/types'

const NOTES_URL = 'https://odsidiann.duckdns.org/'
const LINK_CLASS = 'touch flex items-center py-0.5 text-accent underline'

const RECORD_ROUTES: Record<keyof typeof ru.coachAi.sources.tables, (id: string) => string> = {
  recoveryPlan: () => '/recovery?open=plan',
  lapseReviews: () => '/recovery?open=reviews',
  thoughtRecords: () => '/recovery?open=thought',
  urgesLog: () => '/recovery?open=urges',
  caseFormulation: () => '/chat?open=formulation',
  therapySessions: (id) => `/chat?${new URLSearchParams({ session: id })}`,
}

function isKnownTable(table: string): table is keyof typeof RECORD_ROUTES {
  return Object.hasOwn(RECORD_ROUTES, table)
}

function noteUrl(vault: string, path: string): string {
  const url = new URL(NOTES_URL)
  url.search = new URLSearchParams({ vault, file: path }).toString()
  return url.href
}

export interface SourcesProps {
  sources?: readonly CoachSource[]
  /** Переход к записи внутри Stride — например, закрыть шторку чата. */
  onFollow?: () => void
}

/** «Использовано: N» — заметки и записи, на которые опирался ответ Наставника. */
export function Sources({ sources, onFollow }: SourcesProps) {
  if (!sources?.length) return null
  const t = ru.coachAi.sources
  return (
    <details className="min-w-0 max-w-full text-caption text-label-secondary">
      <summary className="touch cursor-pointer content-center font-semibold text-accent">{t.used(sources.length)}</summary>
      <ul className="flex min-w-0 flex-col gap-0.5 [overflow-wrap:anywhere]">
        {sources.map((source, index) => {
          if (source.kind === 'note') {
            return (
              <li key={index}>
                <a href={noteUrl(source.vault, source.path)} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                  {t.note(source.vault, source.path)}
                </a>
              </li>
            )
          }
          if (!isKnownTable(source.table)) return <li key={index}>{t.record(source.table, source.id)}</li>
          return (
            <li key={index}>
              <Link to={RECORD_ROUTES[source.table](source.id)} onClick={onFollow} className={LINK_CLASS}>
                {t.record(t.tables[source.table], source.id)}
              </Link>
            </li>
          )
        })}
      </ul>
    </details>
  )
}