import { useState } from 'react'
import { Download, Share } from 'lucide-react'
import { ru } from '../../content/ru'
import { useHabitStore } from '../../state/habits'
import { useInstallMode, useInstallStore } from '../../state/install'
import { Button, Card, Icon, Sheet } from '../../design/components'

/** Предложение установить на экран — после первой отметки, а не сразу (SPEC). */
export function InstallBanner() {
  const mode = useInstallMode()
  const hasCheckin = useHabitStore((s) => s.checkins.some((c) => c.status === 'done' || c.status === 'mini'))
  const prompt = useInstallStore((s) => s.prompt)
  const dismiss = useInstallStore((s) => s.dismiss)
  const [iosOpen, setIosOpen] = useState(false)

  if (!mode || !hasCheckin) return null

  return (
    <>
      <Card className="flex flex-col gap-1.5 border border-accent">
        <div className="flex items-start gap-1.5">
          <span className="flex size-[var(--stride-badge)] shrink-0 items-center justify-center rounded-button bg-accent text-on-accent">
            <Icon icon={mode === 'ios' ? Share : Download} size={22} />
          </span>
          <div className="flex flex-col">
            <span className="text-body font-semibold">{ru.install.title}</span>
            <span className="text-caption text-label-secondary">{ru.install.hint}</span>
          </div>
        </div>
        <div className="flex gap-1">
          <Button className="flex-1" onClick={() => (mode === 'prompt' ? void prompt() : setIosOpen(true))}>
            {ru.install.action}
          </Button>
          <Button variant="ghost" onClick={dismiss}>
            {ru.install.later}
          </Button>
        </div>
      </Card>
      <Sheet open={iosOpen} onClose={() => setIosOpen(false)}>
        <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
          <h2 className="text-title font-bold">{ru.install.iosTitle}</h2>
          <ol className="flex flex-col gap-1.5">
            {ru.install.iosSteps.map((step, i) => (
              <li key={step} className="flex items-start gap-1.5 text-body">
                <span className="flex size-[var(--stride-step-dot)] shrink-0 items-center justify-center rounded-full bg-accent text-caption font-bold text-on-accent">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          <p className="text-caption text-label-secondary">{ru.install.iosNote}</p>
          <Button onClick={() => setIosOpen(false)}>{ru.install.done}</Button>
        </div>
      </Sheet>
    </>
  )
}
