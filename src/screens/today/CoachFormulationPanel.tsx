import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Compass, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { ru } from '../../content/ru'
import type { GamblingPathwayId, TherapySessionMode } from '../../db/types'
import { Button, Card, Icon, Slider } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { useRecoveryView } from '../../state/planView'
import {
  selectOpenExperiments,
  selectRankedCdTargets,
  useTherapyStore,
} from '../../state/therapy'
import { useUiStore } from '../../state/ui'

const PATHWAYS: readonly GamblingPathwayId[] = ['conditioned', 'emotional', 'impulsive']

export interface CoachFormulationPanelProps {
  variant: 'page' | 'sheet'
  onClosePanel: () => void
  onSelectMode: (mode: TherapySessionMode) => void
}

export function CoachFormulationPanel({
  variant,
  onClosePanel,
}: CoachFormulationPanelProps) {
  const m = useMotion()
  const toast = useUiStore((s) => s.toast)
  const recoveryView = useRecoveryView()
  const formulation = useTherapyStore((s) => s.formulation)
  const sessions = useTherapyStore((s) => s.sessions)
  const activeSessionId = useTherapyStore((s) => s.activeSessionId)
  const setPathway = useTherapyStore((s) => s.setPathway)
  const recordGsasScore = useTherapyStore((s) => s.recordGsasScore)
  const resolveBelief = useTherapyStore((s) => s.resolveBelief)
  const completeExperiment = useTherapyStore((s) => s.completeExperiment)
  const selectSession = useTherapyStore((s) => s.selectSession)
  const startNewSession = useTherapyStore((s) => s.startNewSession)
  const deleteSession = useTherapyStore((s) => s.deleteSession)

  const gsasHistory = formulation.gsasHistory ?? []
  const latestGsas = gsasHistory.length > 0 ? gsasHistory[gsasHistory.length - 1] : null
  const [gsasDraft, setGsasDraft] = useState(latestGsas?.score ?? 12)
  const [expDrafts, setExpDrafts] = useState<Record<string, string>>({})

  const activePathway: GamblingPathwayId = formulation.pathway ?? 'conditioned'
  const rankedCd = selectRankedCdTargets(formulation)
  const openExperiments = selectOpenExperiments(sessions)
  const { resilience } = recoveryView

  const handleSaveGsas = async () => {
    await recordGsasScore(gsasDraft)
    haptic()
    toast(ru.coachAi.chat.therapy.gsasSaved)
  }

  const handleSwitchSession = async (id: string) => {
    await selectSession(id)
    haptic()
    onClosePanel()
  }

  const handleStartNew = async () => {
    await startNewSession(formulation.pathway === 'impulsive' ? 'checkin' : 'cbt_dialogue')
    haptic()
    onClosePanel()
  }

  return (
    <div
      className={
        variant === 'sheet'
          ? 'flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto py-0.5'
          : 'flex flex-col gap-1.5 py-0.5'
      }
    >
      {recoveryView.plan.enabled && resilience.totalDays > 0 && (
        <Card padding={1} className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 text-caption font-semibold text-ring-green-label">
            <Icon icon={ShieldCheck} size={16} />
            <span>
              {ru.coachAi.chat.therapy.resilienceLabel(
                resilience.cleanDays,
                resilience.totalDays,
                resilience.ratioPct,
              )}
            </span>
          </span>
          <span className="text-caption text-label-secondary">
            {ru.coachAi.chat.therapy.stages[formulation.stageOfChange]}
          </span>
        </Card>
      )}

      <Card padding={1} className="flex flex-col gap-1">
        <span className="text-caption font-semibold text-label-secondary">
          {ru.coachAi.chat.therapy.pathwayTitle}
        </span>
        <div className="flex flex-col gap-1">
          {PATHWAYS.map((p) => {
            const active = activePathway === p
            const info = ru.coachAi.chat.therapy.pathways[p]
            return (
              <motion.button
                key={p}
                type="button"
                whileTap={m.press.whileTap}
                transition={m.spring}
                onClick={() => {
                  haptic()
                  void setPathway(p)
                }}
                className={[
                  'touch flex flex-col items-start rounded-card px-2 py-1 text-left transition-colors',
                  active ? 'bg-accent/15 text-accent' : 'bg-fill text-label',
                ].join(' ')}
              >
                <span className="text-caption font-semibold">{info.title}</span>
                <span className="text-tab-label text-label-secondary">{info.hint}</span>
              </motion.button>
            )
          })}
        </div>
      </Card>

      <Card padding={1} className="flex flex-col gap-1">
        <span className="text-caption font-semibold text-label-secondary">
          {ru.coachAi.chat.therapy.gsasTitle}
        </span>
        <p className="text-caption text-label-secondary">
          {ru.coachAi.chat.therapy.gsasHint(latestGsas?.score ?? null)}
        </p>
        <Slider
          min={0}
          max={48}
          step={1}
          value={gsasDraft}
          onChange={setGsasDraft}
          label={ru.coachAi.chat.therapy.gsasTitle}
          valueText={`${gsasDraft}/48`}
        />
        <Button variant="secondary" onClick={() => void handleSaveGsas()}>
          {ru.coachAi.chat.therapy.gsasSave}
        </Button>
      </Card>

      <Card padding={1} className="flex flex-col gap-1">
        <span className="text-caption font-semibold text-label-secondary">
          {ru.coachAi.chat.therapy.grcsTitle}
        </span>
        {rankedCd.length === 0 ? (
          <p className="text-caption text-label-secondary">{ru.coachAi.chat.therapy.grcsEmpty}</p>
        ) : (
          <div className="flex flex-col gap-1">
            {rankedCd.map((item) => (
              <div key={item.distortionId} className="rounded-card bg-fill/75 px-2 py-1 text-caption">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-label">
                    {ru.coachAi.chat.therapy.grcsDomains[item.grcsDomain]}
                  </span>
                  <span className="text-tab-label font-medium text-accent">
                    {ru.coachAi.chat.therapy.grcsPriority(item.priorityScore, item.frequency)}
                  </span>
                </div>
                <p className="text-label-secondary">{item.triggerQuote}</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card padding={1} className="flex flex-col gap-1">
        <span className="text-caption font-semibold text-label-secondary">
          {ru.coachAi.chat.therapy.coreBeliefsTitle}
        </span>
        {formulation.coreBeliefs.length === 0 ? (
          <p className="text-caption text-label-secondary">{ru.coachAi.chat.therapy.coreBeliefsEmpty}</p>
        ) : (
          <div className="flex flex-col gap-1">
            {formulation.coreBeliefs.map((belief) => (
              <div key={belief.id} className="flex flex-col gap-0.5 rounded-card bg-fill/75 px-2 py-1 text-caption">
                <div className="flex items-start justify-between gap-1">
                  <span className="min-w-0 flex-1 font-medium text-label">{belief.statement}</span>
                  {belief.invalidatedAt ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-ring-green/15 px-1.5 py-0.5 text-tab-label font-semibold text-ring-green-label">
                      <Icon icon={Check} size={11} />
                      <span>{ru.coachAi.chat.therapy.beliefResolved}</span>
                    </span>
                  ) : (
                    <motion.button
                      type="button"
                      whileTap={m.press.whileTap}
                      transition={m.spring}
                      onClick={() => {
                        haptic()
                        void resolveBelief(belief.id, 'core')
                      }}
                      className="shrink-0 rounded-full bg-accent/12 px-1.5 py-0.5 text-tab-label font-semibold text-accent"
                    >
                      {ru.coachAi.chat.therapy.markBeliefResolved}
                    </motion.button>
                  )}
                </div>
                {belief.reframe && (
                  <span className="text-label-secondary">
                    {ru.coachAi.chat.therapy.reframePrefix} {belief.reframe}
                  </span>
                )}
                <span className="text-tab-label text-label-secondary">
                  {ru.coachAi.chat.therapy.convictionPct(belief.convictionPct)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {openExperiments.length > 0 && (
        <Card padding={1} className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-label-secondary">
            {ru.coachAi.chat.therapy.experimentsTitle}
          </span>
          {openExperiments.map(({ experiment }) => (
            <div key={experiment.id} className="flex flex-col gap-1 rounded-card bg-fill/75 p-1.5 text-caption">
              <span className="font-semibold text-label">{experiment.action}</span>
              <span className="text-label-secondary">
                {ru.coachAi.chat.therapy.hypothesisPrefix} {experiment.hypothesis}
              </span>
              <input
                className="field bg-background text-caption"
                value={expDrafts[experiment.id] ?? ''}
                onChange={(e) => setExpDrafts((prev) => ({ ...prev, [experiment.id]: e.target.value }))}
                placeholder={ru.coachAi.chat.therapy.experimentOutcomePlaceholder}
              />
              <Button
                variant="secondary"
                disabled={!(expDrafts[experiment.id] ?? '').trim()}
                onClick={() => {
                  const outcome = (expDrafts[experiment.id] ?? '').trim()
                  if (!outcome) return
                  void completeExperiment(experiment.id, {
                    actualOutcome: outcome,
                    actualAnxiety: Math.max(1, experiment.predictedAnxiety - 2),
                  })
                  haptic()
                }}
              >
                {ru.coachAi.chat.therapy.experimentSave}
              </Button>
            </div>
          ))}
        </Card>
      )}

      <Card padding={1} className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-1">
          <span className="text-caption font-semibold text-label-secondary">
            {ru.coachAi.chat.therapy.sessionsTitle}
          </span>
          <motion.button
            type="button"
            whileTap={m.press.whileTap}
            transition={m.spring}
            onClick={() => void handleStartNew()}
            className="inline-flex items-center gap-0.5 rounded-full bg-accent/12 px-2 py-0.5 text-tab-label font-semibold text-accent"
          >
            <Icon icon={Plus} size={12} />
            <span>{ru.coachAi.chat.therapy.newSession}</span>
          </motion.button>
        </div>
        {sessions.length === 0 ? (
          <p className="text-caption text-label-secondary">{ru.coachAi.chat.therapy.sessionsEmpty}</p>
        ) : (
          <div className="flex flex-col gap-1">
            {sessions.map((session) => {
              const isCurrent = session.id === activeSessionId
              return (
                <div
                  key={session.id}
                  className="flex items-center justify-between gap-1 rounded-card bg-fill/75 px-2 py-1 text-caption"
                >
                  <button
                    type="button"
                    onClick={() => void handleSwitchSession(session.id)}
                    className="flex min-w-0 flex-1 flex-col items-start text-left"
                  >
                    <span className="flex items-center gap-1 font-semibold text-label">
                      <Icon icon={Compass} size={12} className="text-accent" />
                      <span className="truncate">{session.title}</span>
                      {isCurrent && (
                        <span className="rounded-full bg-accent/15 px-1.5 text-tab-label text-accent">
                          {ru.coachAi.chat.therapy.activeBadge}
                        </span>
                      )}
                    </span>
                    {session.summary && (
                      <span className="line-clamp-2 text-tab-label text-label-secondary">
                        {ru.coachAi.chat.therapy.summaryPrefix} {session.summary}
                      </span>
                    )}
                  </button>
                  {sessions.length > 1 && (
                    <motion.button
                      type="button"
                      whileTap={m.pressIcon.whileTap}
                      transition={m.spring}
                      onClick={() => {
                        haptic()
                        void deleteSession(session.id)
                      }}
                      aria-label={ru.coachAi.chat.deleteAdded}
                      className="touch flex size-[var(--stride-touch)] shrink-0 items-center justify-center rounded-full text-label-secondary"
                    >
                      <Icon icon={Trash2} size={14} />
                    </motion.button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
