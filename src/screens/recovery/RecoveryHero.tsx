import { Pencil, Phone, Settings, Waves } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon, OrbitDial } from '../../design/components'
import type { RecoveryView } from '../../state/planView'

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

/** Герой «Опоры»: кольцо устойчивости, рядом — SOS в одно касание, ниже — запись тяги, звонок близкому, настройка плана. */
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

  return (
    <Card padding={2} className="flex flex-col gap-2">
      {/* Крупный шрифт: кнопка уходит под кольцо, а не сжимается рядом с ним */}
      <div className="flex flex-wrap items-center gap-2">
        {resilience && <ResilienceDial resilience={resilience} />}
        <div className="flex min-w-[calc(var(--stride-text-body)*8.5)] flex-1 flex-col items-center gap-0.5 text-center">
          <span className="text-caption font-semibold uppercase text-accent">{copy.sosEyebrow}</span>
          <Button className="w-full" aria-label={`${copy.sosTitle}. ${copy.sosHint}`} onClick={onOpenSos}>
            <span className="flex flex-col items-center py-0.5">
              <span className="flex items-center gap-1 text-title font-bold">
                <Icon icon={Waves} size={24} />
                {copy.hero.sos}
              </span>
              <span className="text-caption font-medium">{copy.hero.sosName}</span>
            </span>
          </Button>
          <span className="text-caption text-label-secondary">{copy.tile.sosMeta}</span>
        </div>
      </div>

      {hint && <p className="text-caption text-label-secondary">{hint}</p>}

      <div className="flex flex-wrap gap-1">
        {supportPhone && supportName && (
          <Button
            variant="secondary"
            size="small"
            className="max-w-full grow"
            onClick={() => {
              window.location.href = `tel:${supportPhone}`
            }}
          >
            <Icon icon={Phone} size={16} />
            {copy.tile.sosCallContact(supportName)}
          </Button>
        )}
        <Button variant="secondary" size="small" className="max-w-full grow" onClick={onRecordUrge}>
          <Icon icon={Pencil} size={16} />
          {copy.tile.sosRecordUrge}
        </Button>
        {onOpenSettings && (
          <Button variant="secondary" size="small" className="max-w-full grow" onClick={onOpenSettings}>
            <Icon icon={Settings} size={16} />
            {copy.editPlan}
          </Button>
        )}
      </div>
    </Card>
  )
}
