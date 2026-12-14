import { useId, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Disclosure, Icon } from '../../design/components'
import { openChatSheet } from '../../design/navigation'

export function SkillGuide({ title, canStart }: { title: string; canStart: boolean }) {
  const [open, setOpen] = useState(false)
  const guideId = useId()
  const guide = ru.skills.coachGuide
  const askCoach = (
    <Button size="small" variant="secondary" className="max-w-full self-start" onClick={() => openChatSheet({ prompt: guide.coachPrompt(title) })}>
      <Icon icon={MessageCircle} size={16} />
      <span>{guide.askCoach}</span>
    </Button>
  )

  if (!canStart) return askCoach

  return (
    <div className="flex flex-col gap-1">
      <Disclosure open={open} onToggle={() => setOpen((shown) => !shown)} label={guide.title} controls={guideId} />
      <Card id={guideId} hidden={!open}>
        <ol className="mb-1.5 flex list-decimal flex-col gap-1 pl-3 text-caption leading-relaxed marker:font-semibold marker:text-ring-green-label">
          <li>{guide.step1}</li>
          <li>{guide.step2}</li>
          <li>{guide.step3}</li>
        </ol>
        {askCoach}
      </Card>
    </div>
  )
}
