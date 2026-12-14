import { Pencil, Phone, Settings, Waves } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon, OrbitDial } from '../../design/components'
import type { RecoveryView } from '../../state/planView'
import { MoodTracker } from './MoodTracker'

type Resilience = RecoveryView['resilience']

/** Кольцо растёт вместе со шрифтом: крупные цифры не выходят на дугу. */
const DIAL_SIZE = 'max(var(--stride-dial-size), calc(var(--stride-text-body) * 7.5))'

/**
 * Кольцо устойчивости: сколько дней из всех прошло спокойно. Срыв счёт не обнуляет.
 * Пока считать нечего (нет даты отказа или первый день), вместо нуля и процентов — спокойная подпись.
 */
function ResilienceDial({ resilience }: { resilience: Resilience }) {
  const copy = ru.plan.recovery.hero
  const { cleanDays, totalDays, ratioPct } = resilience
  const counted = totalDays > 0 && cleanDays > 0
  const idle = totalDays > 0 ? copy.startDial : copy.emptyDial
  return (
    <div className="mx-auto flex shrink-0 flex-col items-center gap-0.5">
      <OrbitDial
        size={DIAL_SIZE}
        main={{ ratio: counted ? cleanDays / totalDays : 0, hasPlan: counted, color: 'var(--color-accent)' }}
        label={counted ? ru.coachAi.chat.therapy.resilienceLabel(cleanDays, totalDays, ratioPct) : idle}
        center={
          counted ? (
            <>
              <span className="text-large-title font-bold tabular-nums">{cleanDays}</span>
              <span className="text-caption tabular-nums text-label-secondary">{copy.daysOf(totalDays)}</span>
            </>
          ) : (
            <span className="px-2 text-caption text-label-secondary">{idle}</span>
          )
        }
      />
      {/* Для скринридера всё это уже есть в подписи кольца */}
      {counted && (
        <span className="text-caption text-label-secondary" aria-hidden="true">
          {copy.resilience} <span className="font-semibold tabular-nums text-label">{copy.resilienceShare(ratioPct)}</span>
        </span>
      )}
    </div>
  )
}

export interface RecoveryHeroProps {
  /** null — личный план выключен: показываем только поддержку. */
  resilience: Resilience | null
  supportName?: string | null
  supportPhone?: string | null
  onOpenSos: () => void
  onRecordUrge: () => void
  onOpenSettings?: () => void
}

/** Срочная помощь и отметка самочувствия доступны в том же порядке с планом и без него. */
export function RecoveryHero({
  resilience,
  supportName,
  supportPhone,
  onOpenSos,
  onRecordUrge,
  onOpenSettings,
}: RecoveryHeroProps) {
  const copy = ru.plan.recovery
  const hint =
    !resilience || resilience.cleanDays > 0
      ? null
      : resilience.totalDays > 0
        ? copy.hero.startHint
        : copy.hero.emptyHint

  const phone = supportPhone?.trim()
  const recordUrge = (
    <Button variant="secondary" size="small" className="w-full" onClick={onRecordUrge}>
      <Icon icon={Pencil} size={16} />
      {copy.tile.sosRecordUrge}
    </Button>
  )

  return (
    <div className="flex flex-col gap-1.5">
      <Card role="group" aria-labelledby="recovery-help-heading" className="flex flex-col gap-1">
        <h2 id="recovery-help-heading" className="text-body font-semibold">{copy.sosEyebrow}</h2>
        <Button aria-label={`${copy.sosTitle}. ${copy.sosHint}`} onClick={onOpenSos}>
          <Icon icon={Waves} size={24} />
          <span className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-1">
            <span className="text-title font-bold">{copy.hero.sos}</span>
            <span className="text-body">{copy.hero.sosName}</span>
          </span>
        </Button>
        {phone && /\d/.test(phone) && (
          <Button variant="secondary" onClick={() => { window.location.href = `tel:${phone}` }}>
            <Icon icon={Phone} size={20} />
            <span className="min-w-0 [overflow-wrap:anywhere]">{copy.tile.sosCallContact(supportName?.trim() || phone)}</span>
          </Button>
        )}
      </Card>

      <MoodTracker />

      {resilience || onOpenSettings ? (
        <Card className="flex flex-wrap items-center gap-1.5">
          {resilience && <ResilienceDial resilience={resilience} />}
          <div className="flex min-w-0 flex-1 basis-[calc(var(--stride-text-caption)*12)] flex-col gap-1">
            {hint && <p className="text-caption text-label-secondary">{hint}</p>}
            {recordUrge}
            {onOpenSettings && (
              <Button variant="ghost" size="small" onClick={onOpenSettings}>
                <Icon icon={Settings} size={16} />
                {copy.editPlan}
              </Button>
            )}
          </div>
        </Card>
      ) : recordUrge}
    </div>
  )
}
