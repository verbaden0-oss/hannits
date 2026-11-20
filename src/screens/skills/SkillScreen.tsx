import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Pencil, Plus, Sparkles, Trash2, TriangleAlert } from 'lucide-react'
import { formatDate, formatDecimal, ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, Icon, Screen, SectionTitle, Sheet } from '../../design/components'
import { useGoBack } from '../../design/navigation'
import { useUiStore } from '../../state/ui'
import { useMotion } from '../../design/motion'
import { today } from '../../engine/dates'
import { useSkillStore } from '../../state/skills'
import { useSkillView } from '../../state/skillViews'
import { SkillEditSheet } from './SkillEditSheet'

export function SkillScreen() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const m = useMotion()
  const view = useSkillView(id)
  const stageReady = useSkillStore((s) => s.stageReady[id] ?? false)
  const slowDown = useSkillStore((s) => s.slowDown[id] ?? false)
  const advanceStage = useSkillStore((s) => s.advanceStage)
  const applySlowDown = useSkillStore((s) => s.applySlowDown)
  const dismissSlowDown = useSkillStore((s) => s.dismissSlowDown)
  const reviewCard = useSkillStore((s) => s.reviewCard)
  const addCard = useSkillStore((s) => s.addCard)
  const removeCard = useSkillStore((s) => s.removeCard)

  const removeSkill = useSkillStore((s) => s.remove)
  const toast = useUiStore((s) => s.toast)
  const goBack = useGoBack('/path')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState(false)
  const [showAllCards, setShowAllCards] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')

  if (!view) {
    return (
      <Screen title={ru.screens.skill} back="/path">
        <Card>
          <p className="text-body text-label-secondary">{ru.skill.notFound}</p>
        </Card>
      </Screen>
    )
  }

  const { skill, stage, xp, stageSessions, stageAvg, history, due, cards: skillCards } = view
  const year = Number(today().slice(0, 4))
  const card = due[0]

  const review = async (success: boolean) => {
    if (!card) return
    setRevealed(false)
    await reviewCard(card.id, success)
  }

  const saveCard = async () => {
    if (!front.trim() || !back.trim()) return
    await addCard(skill.id, front.trim(), back.trim())
    setFront('')
    setBack('')
    setAdding(false)
  }

  return (
    <Screen
      title={skill.title}
      subtitle={`${ru.skills.kind[skill.kind]} · ${ru.skill.xp(xp)}`}
      back="/path"
      trailing={
        <button type="button" onClick={() => setEditing(true)} className="touch flex items-center justify-center text-accent" aria-label={ru.skill.edit}>
          <Icon icon={Pencil} size={22} />
        </button>
      }
    >
      {stage && (
        <Button className="w-full" onClick={() => navigate(`/skill/${skill.id}/session`)}>
          {ru.skills.startSession} · {ru.common.minutes(stage.minutes)}
        </Button>
      )}

      {stageReady && stage && (
        <Card className="flex flex-col gap-1.5 border border-ring-green">
          <p className="flex items-start gap-1 text-body">
            <Icon icon={Sparkles} className="shrink-0 text-success" />
            {skill.kind === 'hobby' ? ru.skill.stageReadyHobby : ru.skill.stageReady}
          </p>
          <Button onClick={() => void advanceStage(skill.id)}>{ru.skill.advance}</Button>
        </Card>
      )}

      {slowDown && stage && (
        <Card className="flex flex-col gap-1.5 border border-warning">
          <p className="flex items-start gap-1 text-body">
            <Icon icon={TriangleAlert} className="shrink-0 text-warning" />
            {ru.skill.slowDown}
          </p>
          <Button variant="secondary" className="bg-background" onClick={() => void applySlowDown(skill.id, 'extend')}>
            {ru.skill.extend}
          </Button>
          <Button variant="secondary" className="bg-background" onClick={() => void applySlowDown(skill.id, 'shorten')}>
            {ru.skill.shorten}
          </Button>
          <Button variant="ghost" onClick={() => void dismissSlowDown(skill.id)}>
            {ru.common.later}
          </Button>
        </Card>
      )}

      {skill.goal && (
        <Card className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold uppercase text-label-secondary">{ru.skill.goal}</span>
          <p className="text-body">{skill.goal}</p>
        </Card>
      )}

      <SectionTitle>{ru.skill.plan}</SectionTitle>
      <Card padding={2}>
        <ol className="flex flex-col">
          {skill.stages.map((s, i) => {
            const isDone = i < skill.currentStage
            const isCurrent = i === skill.currentStage
            return (
              <li key={s.key} className="flex gap-2">
                <div className="flex flex-col items-center">
                  <span
                    className={[
                      'flex size-[var(--stride-step-dot)] shrink-0 items-center justify-center rounded-full text-caption font-bold',
                      isDone ? 'bg-success text-on-accent' : isCurrent ? 'bg-accent text-on-accent' : 'bg-fill text-label-secondary',
                    ].join(' ')}
                  >
                    {isDone ? <Icon icon={Check} size={16} /> : i + 1}
                  </span>
                  {i < skill.stages.length - 1 && <span className="w-[var(--stride-step-line)] flex-1 bg-fill" />}
                </div>
                <div className="flex flex-col pb-2">
                  <span className={['text-body font-semibold', !isDone && !isCurrent ? 'text-label-secondary' : ''].join(' ')}>
                    {ru.stages[s.key]}
                    {isCurrent && <span className="ml-1 text-caption font-semibold text-accent">{ru.skill.current}</span>}
                  </span>
                  <span className="text-caption text-label-secondary">{ru.skillBuilder.planStage(s.weeks, s.minutes, s.targetSessions)}</span>
                  {isCurrent && (
                    <span className="text-caption">
                      {ru.skills.sessionsProgress(stageSessions, s.targetSessions)}
                      {stageSessions > 0 && ` · ${ru.skill.avgRating(formatDecimal(stageAvg))}`}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
        {!stage && <p className="text-body font-semibold text-success">{ru.skills.finished}</p>}
      </Card>

      <SectionTitle
        trailing={
          <button type="button" onClick={() => setAdding(true)} className="touch flex items-center justify-center text-accent" aria-label={ru.skill.cardAdd}>
            <Icon icon={Plus} />
          </button>
        }
      >
        {ru.skill.cardsTitle}
      </SectionTitle>
      {card ? (
        <Card padding={3} className="flex flex-col gap-2">
          <span className="text-caption text-label-secondary">{ru.common.cards(due.length)}</span>
          <p className="text-title font-bold">{card.front}</p>
          <AnimatePresence mode="wait" initial={false}>
            {revealed ? (
              <motion.div key="answer" variants={m.fade} initial="initial" animate="animate" exit="exit" className="flex flex-col gap-2">
                <p className="text-body text-label-secondary">{card.back}</p>
                <div className="flex gap-1">
                  <Button variant="secondary" className="flex-1 bg-background" onClick={() => void review(false)}>
                    {ru.skill.cardForgot}
                  </Button>
                  <Button className="flex-1" onClick={() => void review(true)}>
                    {ru.skill.cardRemember}
                  </Button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="question" variants={m.fade} initial="initial" animate="animate" exit="exit">
                <Button variant="secondary" className="w-full bg-background" onClick={() => setRevealed(true)}>
                  {ru.skill.cardShow}
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>
      ) : (
        <Card>
          <p className="text-body text-label-secondary">
            {skillCards.length > 0 ? ru.skill.cardsDone : ru.skill.cardsEmpty}
          </p>
        </Card>
      )}
      {skillCards.length > 0 && (
        <Button variant="ghost" className="w-full text-caption text-label-secondary" onClick={() => setShowAllCards(true)}>
          {ru.skill.allCardsTitle} ({skillCards.length})
        </Button>
      )}

      <SectionTitle>{ru.skill.history}</SectionTitle>
      <Card padding={1}>
        {history.length === 0 ? (
          <p className="p-1 text-body text-label-secondary">{ru.skill.historyEmpty}</p>
        ) : (
          <ul className="flex flex-col">
            {history.slice(0, 8).map((s, i) => (
              <li key={s.id} className={['flex items-center justify-between gap-2 p-1', i > 0 ? 'row-separator' : ''].join(' ')}>
                <span className="flex flex-col">
                  <span className="text-body">{s.focus ?? ru.screens.session}</span>
                  <span className="text-caption text-label-secondary">
                    {formatDate(s.date, year)} · {ru.common.minutes(s.minutes)}
                  </span>
                </span>
                <span className="text-body font-semibold text-accent">{ru.skill.rating(s.rating)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Button variant="ghost" className="w-full text-danger" onClick={() => setConfirmDelete(true)}>
        <Icon icon={Trash2} size={20} />
        {ru.skill.delete}
      </Button>
      <ConfirmSheet
        open={confirmDelete}
        title={ru.skill.deleteTitle(skill.title)}
        message={ru.skill.deleteHint}
        confirmLabel={ru.skill.deleteAction}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          // Сначала уходим с экрана, потом удаляем — без вспышки «Навык не найден».
          const skillId = skill.id
          goBack()
          void removeSkill(skillId).then(() => toast(ru.skill.deleted)).catch(() => toast(ru.common.saveError))
        }}
      />

      <SkillEditSheet skill={editing ? skill : null} onClose={() => setEditing(false)} />

      <Sheet open={adding} onClose={() => setAdding(false)} label={ru.skill.cardAdd}>
        <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
          <h2 className="text-title font-bold">{ru.skill.cardAdd}</h2>
          <label className="flex flex-col gap-0.5">
            <span className="px-1 text-caption text-label-secondary">{ru.skill.cardFront}</span>
            <input className="field bg-background" value={front} onChange={(e) => setFront(e.target.value)} placeholder={ru.skill.cardFrontPlaceholder} />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="px-1 text-caption text-label-secondary">{ru.skill.cardBack}</span>
            <input className="field bg-background" value={back} onChange={(e) => setBack(e.target.value)} placeholder={ru.skill.cardBackPlaceholder} />
          </label>
          <Button onClick={() => void saveCard()} disabled={!front.trim() || !back.trim()}>
            {ru.common.save}
          </Button>
        </div>
      </Sheet>

      <Sheet open={showAllCards} onClose={() => setShowAllCards(false)} label={ru.skill.allCardsTitle}>
        <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
          <h2 className="text-title font-bold">{ru.skill.allCardsTitle}</h2>
          {skillCards.length === 0 ? (
            <p className="text-body text-label-secondary">{ru.skill.allCardsEmpty}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {skillCards.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 rounded-card bg-background p-1.5">
                  <div className="flex flex-col">
                    <span className="text-body font-semibold">{c.front}</span>
                    <span className="text-caption text-label-secondary">{c.back}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeCard(c.id)
                      toast(ru.skill.deletedCard)
                    }}
                    className="touch flex items-center justify-center text-danger"
                    aria-label={ru.skill.deleteCard}
                  >
                    <Icon icon={Trash2} size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
    </Screen>
  )
}
