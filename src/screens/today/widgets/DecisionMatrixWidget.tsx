import { useState } from 'react'
import { motion } from 'framer-motion'
import { CalendarClock, Check, Scale, TriangleAlert } from 'lucide-react'
import { ru } from '../../../content/ru'
import { Button, Icon } from '../../../design/components'
import { haptic } from '../../../design/haptics'
import { useMotion } from '../../../design/motion'
import type { ChatWidgetSpec } from '../../../engine/coach/bridges'
import { useCoachAgentStore } from '../../../state/coachAgent'
import { useSyncStore } from '../../../state/sync'

type Spec = Extract<ChatWidgetSpec, { kind: 'decision_matrix' }>

const REVIEW_DAYS = [14, 30] as const

/** Выбор варианта с плюсами и рисками; решение возвращается на проверку через 14 или 30 дней. */
export function DecisionMatrixWidget({ spec }: { spec: Spec }) {
  const m = useMotion()
  const token = useSyncStore((s) => s.session?.token ?? null)
  const saveDecision = useCoachAgentStore((s) => s.saveDecision)
  const [picked, setPicked] = useState(0)
  const [reviewDays, setReviewDays] = useState<Spec['reviewDays']>(spec.reviewDays)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const t = ru.coachAi.chat.therapy.widgets.decision
  const option = spec.options[picked] ?? spec.options[0]
  const saved = status === 'saved'

  const save = async () => {
    if (!option || status === 'saving' || saved) return
    setStatus('saving')
    const alternatives: string[] = []
    spec.options.forEach((other, index) => {
      if (index !== picked) alternatives.push(other.label)
    })
    const ok = await saveDecision(
      {
        title: spec.title,
        chosenOption: option.label,
        alternatives,
        rationale: option.upside,
        premortemRisk: spec.premortem || option.risk,
        expectedOutcome: spec.expectedOutcome,
        reviewDays,
      },
      token,
    )
    if (ok) haptic()
    setStatus(ok ? 'saved' : 'failed')
  }

  return (
    <motion.div
      variants={m.chipPop}
      initial="initial"
      animate="animate"
      transition={m.spring}
      className="surface flex flex-col gap-1.5 rounded-card border border-accent/20 p-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex items-center gap-0.5 rounded-full bg-accent/15 px-1.5 py-0.5 text-tab-label font-semibold text-accent">
          <Icon icon={Scale} size={12} />
          <span>{t.badge}</span>
        </span>
        <span className="inline-flex items-center gap-0.5 rounded-full bg-fill px-1.5 py-0.5 text-tab-label font-medium text-label-secondary">
          <Icon icon={CalendarClock} size={12} />
          <span>{t.daysLabel(reviewDays)}</span>
        </span>
      </div>

      <p className="text-body font-semibold leading-snug text-label">{spec.title}</p>

      <div className="flex flex-col gap-1">
        <span className="text-caption font-medium text-label-secondary">{t.pickOptionLabel}</span>
        {spec.options.map((item, index) => {
          const active = index === picked
          return (
            <motion.button
              key={index}
              type="button"
              disabled={saved}
              whileTap={m.press.whileTap}
              transition={m.spring}
              onClick={() => {
                haptic()
                setPicked(index)
              }}
              aria-pressed={active}
              className={[
                'flex flex-col gap-0.5 rounded-card border p-1.5 text-left transition-colors',
                active ? 'border-accent bg-accent/10' : 'border-separator bg-fill/50',
              ].join(' ')}
            >
              <span className="text-sm font-semibold text-label">{item.label}</span>
              <span className="text-caption text-ring-green-label">{`${t.upsideLabel}: ${item.upside}`}</span>
              <span className="text-caption text-label-secondary">{`${t.riskLabel}: ${item.risk}`}</span>
            </motion.button>
          )
        })}
      </div>

      {spec.premortem && (
        <div className="flex items-start gap-1 rounded-card bg-fill/60 p-1.5 text-caption">
          <Icon icon={TriangleAlert} size={14} className="mt-0.5 shrink-0 text-ring-red-label" />
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold text-label-secondary">{t.premortemLabel}</span>
            <p className="leading-snug text-label">{spec.premortem}</p>
          </div>
        </div>
      )}
      {spec.expectedOutcome && (
        <div className="flex flex-col gap-0.5 rounded-card bg-fill/60 p-1.5 text-caption">
          <span className="font-semibold text-accent">{t.expectedLabel}</span>
          <p className="leading-snug text-label">{spec.expectedOutcome}</p>
        </div>
      )}

      {!saved && (
        <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
          <span className="text-caption text-label-secondary">{t.horizonLabel}</span>
          <div className="flex items-center gap-1">
            {REVIEW_DAYS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => {
                  haptic()
                  setReviewDays(days)
                }}
                aria-pressed={reviewDays === days}
                className={[
                  'touch rounded-full px-2 text-caption font-medium transition-colors',
                  reviewDays === days ? 'bg-accent text-on-accent' : 'bg-fill text-label',
                ].join(' ')}
              >
                {t.daysLabel(days)}
              </button>
            ))}
          </div>
        </div>
      )}

      {status === 'failed' && (
        <p role="alert" className="text-caption text-ring-red-label">
          {t.errorNote}
        </p>
      )}
      {saved ? (
        <div role="status" className="flex items-center gap-1 rounded-card bg-accent/12 px-2 py-1 text-caption font-semibold text-accent">
          <Icon icon={Check} size={14} />
          <span>{t.savedNote(reviewDays)}</span>
        </div>
      ) : (
        <Button onClick={() => void save()} disabled={status === 'saving'}>
          {status === 'saving' ? t.saving : t.saveCta}
        </Button>
      )}
    </motion.div>
  )
}