import { useId } from 'react'
import { ChevronDown, ChevronUp, PenLine } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, HabitIcon, Icon } from '../../design/components'
import { JOURNAL_TEMPLATES, type JournalTemplateKey } from './templates'

interface JournalQuickEntryProps {
  expanded: boolean
  onToggle: () => void
  onTemplate: (template: JournalTemplateKey) => void
}

export function JournalQuickEntry({ expanded, onToggle, onTemplate }: JournalQuickEntryProps) {
  const listId = useId()
  return (
    <div className="@container flex flex-col gap-1 text-caption">
      <div className="grid grid-cols-1 gap-1 @min-[17em]:grid-cols-2">
        <Button size="small" onClick={() => onTemplate('thought')}>
          <Icon icon={PenLine} size={16} />
          <span className="text-balance">{ru.journal.writeThought}</span>
        </Button>
        <Button size="small" variant="secondary" aria-expanded={expanded} aria-controls={listId} onClick={onToggle}>
          <span className="text-balance">{ru.journal.otherTemplates}</span>
          <Icon icon={expanded ? ChevronUp : ChevronDown} size={16} />
        </Button>
      </div>
      <div id={listId} hidden={!expanded}>
        {expanded && (
          <Card padding={1}>
            {JOURNAL_TEMPLATES.map(({ key, icon, color }) => {
              if (key === 'thought') return null
              const { title, meta } = ru.journal.templates[key]
              return (
                <Button
                  key={key}
                  size="small"
                  variant="ghost"
                  className="w-full"
                  aria-label={`${title}. ${meta}`}
                  onClick={() => onTemplate(key)}
                >
                  <HabitIcon name={icon} color={color} size={36} />
                  <span className="flex flex-1 flex-col break-words text-left">
                    <span className="text-body text-label">{title}</span>
                    <span className="text-caption font-normal text-label-secondary">{meta}</span>
                  </span>
                </Button>
              )
            })}
          </Card>
        )}
      </div>
    </div>
  )
}
