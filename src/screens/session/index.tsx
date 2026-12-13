import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { GraduationCap, Pause, Play, Square, Target, X } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Chip, ConfirmSheet, Icon, Ring, Screen, Slider } from '../../design/components'
import { useMotion } from '../../design/motion'
import { useSkillStore } from '../../state/skills'
import { useUiStore } from '../../state/ui'
import { haptic, playCompletionChime } from '../../design/haptics'
import { useGoBack } from '../../design/navigation'
import { readJSON, writeJSON } from '../../state/local'

type Phase = 'focus' | 'timer' | 'rate'

/** Сессия короче минуты не засчитывается — случайное касание не должно двигать план. */
const MIN_SECONDS = 60
const TICK_MS = 250

function format(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/**
 * Состояние сессии хранится в localStorage: iPhone выгружает свёрнутое PWA,
 * автообновление тоже перезагружает страницу — таймер не должен теряться.
 */
interface StoredSession {
  phase: Phase
  focus: string
  /** Накоплено секунд до текущего запуска. */
  base: number
  /** Время запуска (Date.now) или null — на паузе. */
  startedAt: number | null
}

const storeKey = (skillId: string) => `stride:session:${skillId}`

function isStoredSession(v: unknown): v is StoredSession {
  if (typeof v !== 'object' || v === null) return false
  const s = v as Record<string, unknown>
  return (
    (s.phase === 'focus' || s.phase === 'timer' || s.phase === 'rate') &&
    typeof s.focus === 'string' &&
    typeof s.base === 'number' &&
    (s.startedAt === null || typeof s.startedAt === 'number')
  )
}

function readStored(skillId: string): StoredSession | null {
  return readJSON(storeKey(skillId), isStoredSession)
}

function writeStored(skillId: string, value: StoredSession | null): void {
  writeJSON(storeKey(skillId), value)
}

function elapsedOf(s: StoredSession, now: number): number {
  return s.base + (s.startedAt !== null ? (now - s.startedAt) / 1000 : 0)
}

/** Не даём экрану погаснуть, пока идёт таймер (где поддерживается Wake Lock). */
function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const request = () => {
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (cancelled) void l.release()
          else lock = l
        })
        .catch(() => undefined)
    }
    request()
    const onVisible = () => {
      if (document.visibilityState === 'visible') request()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => undefined)
    }
  }, [active])
}

/** Сессия: цель → таймер → самооценка (осознанная практика в едином стиле Stride). */
export function SessionScreen() {
  const { id = '' } = useParams<{ id: string }>()
  const m = useMotion()
  const goBack = useGoBack(`/skill/${id}`)
  const skill = useSkillStore((s) => s.skills.find((k) => k.id === id))
  const addSession = useSkillStore((s) => s.addSession)
  const toast = useUiStore((s) => s.toast)

  const [state, setState] = useState<StoredSession>(
    () => readStored(id) ?? { phase: 'focus', focus: '', base: 0, startedAt: null },
  )
  const [now, setNow] = useState(() => Date.now())
  const [rating, setRating] = useState(7)
  const [saving, setSaving] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const notified = useRef(false)
  const [wasRestored] = useState(() => readStored(id) !== null)

  const running = state.startedAt !== null
  const elapsed = elapsedOf(state, now)
  const stage = skill?.stages[skill.currentStage]
  const target = (stage?.minutes ?? skill?.minutesPerSession ?? 15) * 60
  const left = target - elapsed

  // Сохраняем всё, кроме пустого начального шага.
  useEffect(() => {
    const pristine = state.phase === 'focus' && state.base === 0 && state.startedAt === null && !state.focus
    writeStored(id, pristine ? null : state)
  }, [id, state])

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [running])

  // Вернулись к незаконченной сессии (приложение выгружалось) — скажем, что таймер продолжается.
  useEffect(() => {
    if (wasRestored && state.phase === 'timer') toast(ru.session.restored)
    // только при открытии экрана
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (left <= 0 && running && !notified.current) {
      notified.current = true
      haptic([60, 60, 60])
      playCompletionChime()
      toast(ru.session.timeUp)
    }
  }, [left, running, toast])

  useWakeLock(running && state.phase === 'timer')

  const start = () => {
    haptic()
    setNow(Date.now())
    setState((s) => ({ ...s, phase: 'timer', startedAt: s.startedAt ?? Date.now() }))
  }
  const pause = () => {
    haptic()
    setState((s) => ({ ...s, base: elapsedOf(s, Date.now()), startedAt: null }))
  }
  const toggle = () => (running ? pause() : start())
  const finish = () => {
    haptic()
    const t = Date.now()
    setNow(t)
    setState((s) => ({ ...s, phase: 'rate', base: elapsedOf(s, t), startedAt: null }))
  }

  if (!skill) {
    return (
      <Screen title={ru.screens.session} back="/plan?tab=skills">
        <Card>
          <p className="text-body text-label-secondary">{ru.skill.notFound}</p>
        </Card>
      </Screen>
    )
  }

  const save = async () => {
    if (saving || elapsed < MIN_SECONDS) return
    setSaving(true)
    try {
      const minutes = Math.max(1, Math.round(elapsed / 60))
      await addSession(skill.id, { minutes, focus: state.focus.trim() || null, rating })
      writeStored(id, null)
      toast(ru.session.saved(minutes))
      goBack()
    } catch {
      toast(ru.common.saveError)
    } finally {
      setSaving(false)
    }
  }

  const discard = () => {
    writeStored(id, null)
    goBack()
  }

  const requestCloseSession = () => {
    haptic()
    if (elapsed >= MIN_SECONDS) {
      pause()
      setConfirmDiscard(true)
    } else {
      discard()
    }
  }

  const closeButton = (
    <motion.button
      type="button"
      whileTap={m.pressIcon.whileTap}
      transition={m.spring}
      onClick={requestCloseSession}
      aria-label={ru.common.close}
      className="touch flex items-center justify-center rounded-full text-label-secondary"
    >
      <Icon icon={X} size={22} />
    </motion.button>
  )

  const discardSheet = (
    <ConfirmSheet
      open={confirmDiscard}
      title={ru.session.discardTitle}
      message={ru.session.discardHint}
      confirmLabel={ru.session.discardAction}
      danger
      onClose={() => setConfirmDiscard(false)}
      onConfirm={discard}
    />
  )

  if (state.phase === 'focus') {
    return (
      <Screen title={ru.session.focusTitle} subtitle={skill.title} back={`/skill/${skill.id}`}>
        <Card padding={2} className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
              <Icon icon={Target} size={20} />
            </span>
            <p className="text-body text-label-secondary">{ru.session.focusHint}</p>
          </div>
          <input
            className="field bg-background"
            value={state.focus}
            onChange={(e) => setState((s) => ({ ...s, focus: e.target.value }))}
            placeholder={ru.session.focusPlaceholder}
            enterKeyHint="go"
            onKeyDown={(e) => {
              if (e.key === 'Enter') start()
            }}
          />
          <div className="flex flex-wrap gap-1 pt-0.5">
            {ru.session.focusSuggestions.map((s) => (
              <Chip
                key={s}
                selected={state.focus === s}
                onClick={() => {
                  haptic()
                  setState((p) => ({ ...p, focus: s }))
                }}
                className="text-caption"
              >
                {s}
              </Chip>
            ))}
          </div>
        </Card>
        <Button className="w-full" onClick={start}>
          <Icon icon={Play} size={18} />
          {state.base > 0 ? ru.session.resume : ru.session.start} · {ru.common.minutes(Math.round(target / 60))}
        </Button>
        {discardSheet}
      </Screen>
    )
  }

  if (state.phase === 'timer') {
    const overtime = left < 0
    return (
      <Screen
        title={skill.title}
        subtitle={state.focus || (stage ? ru.stages[stage.key] : undefined)}
        back={() => {
          // Назад из таймера — пауза и шаг «цель»: прошедшее время не теряется.
          setState((s) => ({ ...s, phase: 'focus', base: elapsedOf(s, Date.now()), startedAt: null }))
        }}
        trailing={closeButton}
      >
        <Card padding={3} className="flex flex-col items-center gap-2">
          {stage && (
            <span className="inline-flex items-center gap-1 rounded-full bg-ring-green/15 px-2 py-0.5 text-caption font-semibold text-ring-green-label">
              <Icon icon={GraduationCap} size={14} />
              <span>{`${ru.stages[stage.key]} · ${ru.common.minutes(stage.minutes)}`}</span>
            </span>
          )}
          <div className="relative mx-auto flex items-center justify-center py-1" role="timer" aria-live="off">
            <Ring
              value={{
                ratio: Math.min(1, elapsed / target),
                hasPlan: true,
                color: overtime ? 'var(--color-ring-green)' : 'var(--color-accent)',
              }}
              size="var(--stride-timer-size)"
              stroke={10}
              label={format(left)}
            />
            <span className={['absolute text-[length:var(--stride-text-timer)] font-semibold tabular-nums', running ? '' : 'opacity-50'].join(' ')}>
              {overtime ? `+${format(-left)}` : format(left)}
            </span>
          </div>
          {overtime && <p className="text-center text-body font-semibold text-success">{ru.session.timeUp}</p>}
        </Card>
        <div className="flex gap-1">
          <Button variant="secondary" className="flex-1" onClick={toggle}>
            <Icon icon={running ? Pause : Play} size={20} />
            {running ? ru.session.pause : ru.session.resume}
          </Button>
          <Button className="flex-1" onClick={finish}>
            <Icon icon={Square} size={18} />
            {ru.session.finish}
          </Button>
        </div>
        {discardSheet}
      </Screen>
    )
  }

  const tooShort = elapsed < MIN_SECONDS
  return (
    <Screen
      title={ru.session.rateTitle}
      subtitle={skill.title}
      back={() => setState((s) => ({ ...s, phase: 'timer' }))}
      trailing={closeButton}
    >
      {tooShort ? (
        <>
          <Card padding={2} className="flex flex-col gap-1">
            <p className="text-body">{ru.session.tooShort}</p>
          </Card>
          <Button className="w-full" onClick={start}>
            {ru.session.backToTimer}
          </Button>
          <Button variant="ghost" className="w-full text-danger" onClick={discard}>
            {ru.session.discard}
          </Button>
        </>
      ) : (
        <>
          <Card padding={2} className="flex flex-col gap-2">
            <p className="text-body text-label-secondary">{ru.session.rateHint}</p>
            <p className="text-center text-large-title font-bold tabular-nums text-accent">{rating}/10</p>
            <Slider
              label={ru.session.rateTitle}
              min={1}
              max={10}
              value={rating}
              onChange={setRating}
              minLabel={ru.session.rateLow}
              maxLabel={ru.session.rateHigh}
              valueText={`${rating}/10`}
            />
            <p className="text-center text-caption text-label-secondary">
              {ru.common.minutes(Math.max(1, Math.round(elapsed / 60)))}
            </p>
          </Card>
          <Button className="w-full" onClick={() => void save()} disabled={saving}>
            {ru.session.save}
          </Button>
          <Button variant="ghost" className="w-full text-danger" onClick={() => setConfirmDiscard(true)}>
            {ru.session.discard}
          </Button>
        </>
      )}
      {discardSheet}
    </Screen>
  )
}
