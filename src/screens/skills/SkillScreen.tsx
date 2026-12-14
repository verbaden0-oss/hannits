import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Check, Gamepad2, Layers, MessageCircle, Pencil, Play, Plus, Sparkles, Target, Trash2, TriangleAlert } from 'lucide-react'
import { formatDate, formatDecimal, ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, EntityTile, FlipTile, Icon, IconButton, RingBadge, Screen, SectionTitle, Sheet } from '../../design/components'
import { haptic } from '../../design/haptics'
import { openChatSheet, useGoBack } from '../../design/navigation'
import { useUiStore } from '../../state/ui'
import { today } from '../../engine/dates'
import { useSkillStore } from '../../state/skills'
import { useSkillView } from '../../state/skillViews'
import { ChatButton } from '../shell/ChatButton'
import { SkillEditSheet } from './SkillEditSheet'

export function SkillScreen() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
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
  const goBack = useGoBack('/plan?tab=skills')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState(false)
  const [showAllCards, setShowAllCards] = useState(false)
  const [returnToAllCards, setReturnToAllCards] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')

  if (!view) {
    return (
      <Screen title={ru.screens.skill} back="/plan?tab=skills">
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
    if (returnToAllCards) {
      setReturnToAllCards(false)
      setShowAllCards(true)
    }
  }

  return (
    <Screen
      title={skill.title}
      subtitle={`${ru.skills.kind[skill.kind]} · ${ru.skill.xp(xp)}`}
      back="/plan?tab=skills"
      trailing={
        <div className="flex items-center">
          <ChatButton />
          <IconButton icon={Pencil} label={ru.skill.edit} onClick={() => setEditing(true)} />
        </div>
      }
    >
      {(stage || skill.goal) && (
        <div className="grid grid-cols-2 gap-1">
          {stage && (
            <EntityTile
              wide={!skill.goal}
              flipped={false}
              color="var(--color-ring-green)"
              label={`${ru.skills.startSession} · ${ru.stages[stage.key]}. ${ru.skills.sessionsProgress(stageSessions, stage.targetSessions)}`}
              onPress={() => navigate(`/skill/${skill.id}/session`)}
              leading={
                <RingBadge
                  size="var(--stride-list-icon)"
                  value={{ ratio: stageSessions / Math.max(1, stage.targetSessions), hasPlan: true, color: 'var(--color-ring-green)' }}
                  label={ru.skills.sessionsProgress(stageSessions, stage.targetSessions)}
                >
                  <Icon icon={Play} size={16} className="text-ring-green-label" />
                </RingBadge>
              }
              title={ru.skills.startSession}
              meta={<span className="truncate tabular-nums">{`${ru.stages[stage.key]} · ${ru.common.minutes(stage.minutes)}`}</span>}
            />
          )}
          {skill.goal && (
            <EntityTile
              wide={!stage}
              flipped={false}
              color="var(--color-accent)"
              label={`${ru.skill.goal}: ${skill.goal}`}
              onPress={() => setEditing(true)}
              leading={
                <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
                  <Icon icon={Target} size={20} />
                </span>
              }
              title={skill.goal}
              meta={<span className="truncate">{ru.skill.goal}</span>}
            />
          )}
        </div>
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
          <Button variant="secondary" onClick={() => void applySlowDown(skill.id, 'extend')}>
            {ru.skill.extend}
          </Button>
          <Button variant="secondary" onClick={() => void applySlowDown(skill.id, 'shorten')}>
            {ru.skill.shorten}
          </Button>
          <Button variant="ghost" onClick={() => void dismissSlowDown(skill.id)}>
            {ru.common.later}
          </Button>
        </Card>
      )}

      <Card padding={2} className="flex flex-col gap-1.5 border border-ring-green/30 bg-ring-green/5">
        <p className="flex items-center gap-1 text-caption font-bold text-ring-green-label">
          <Icon icon={Gamepad2} size={16} className="shrink-0" />
          <span>{ru.skills.coachGuide.title}</span>
        </p>
        <div className="flex flex-col gap-1 text-caption leading-relaxed text-label">
          <p>{ru.skills.coachGuide.step1}</p>
          <p>{ru.skills.coachGuide.step2}</p>
          <p>{ru.skills.coachGuide.step3}</p>
        </div>
        <Button
          size="small"
          variant="secondary"
          className="max-w-full self-start"
          onClick={() => openChatSheet({ prompt: ru.skills.coachGuide.coachPrompt(skill.title) })}
        >
          <Icon icon={MessageCircle} size={16} />
          {ru.skills.coachGuide.askCoach}
        </Button>
      </Card>

      <SectionTitle>{ru.skill.plan}</SectionTitle>
      <Card padding={2}>
        <ol className="flex flex-col gap-1.5">
          {skill.stages.map((s, i) => {
            const isDone = i < skill.currentStage
            const isCurrent = i === skill.currentStage
            const status = isDone ? ru.skill.stageDone : isCurrent ? ru.skill.current : null
            const stageMeta = isCurrent
              ? `${ru.skills.sessionsProgress(stageSessions, s.targetSessions)}${stageSessions > 0 ? ` · ${ru.skill.avgRating(formatDecimal(stageAvg))}` : ''}`
              : ru.skillBuilder.planStage(s.weeks, s.minutes, s.targetSessions)
            return (
              <li key={s.key} className="flex items-center gap-1.5" aria-current={isCurrent ? 'step' : undefined}>
                {/* Пройденный этап — полное кольцо, текущий заполняют сессии, будущий — спокойное серое */}
                <RingBadge
                  size="var(--stride-ring-small)"
                  value={{
                    ratio: isCurrent ? stageSessions / Math.max(1, s.targetSessions) : 1,
                    hasPlan: isDone || isCurrent,
                    color: isDone ? 'var(--color-ring-green)' : 'var(--color-accent)',
                  }}
                  label={ru.skills.stageOf(i + 1, skill.stages.length)}
                >
                  {isDone ? (
                    <Icon icon={Check} size={20} className="text-ring-green-label" />
                  ) : (
                    <span className={['text-body', isCurrent ? 'text-accent' : 'text-label-secondary'].join(' ')}>{i + 1}</span>
                  )}
                </RingBadge>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="flex flex-wrap items-baseline gap-x-1">
                    <span className={['break-words text-body font-semibold', status ? '' : 'text-label-secondary'].join(' ')}>{ru.stages[s.key]}</span>
                    {status && (
                      <span className={['text-caption font-semibold', isDone ? 'text-ring-green-label' : 'text-accent'].join(' ')}>{status}</span>
                    )}
                  </span>
                  <span className="text-caption tabular-nums text-label-secondary">{stageMeta}</span>
                </div>
              </li>
            )
          })}
        </ol>
      </Card>
      {!stage && <p className="px-1 text-body font-semibold text-success">{ru.skills.finished}</p>}

      <SectionTitle
        trailing={
          <IconButton
            icon={Plus}
            label={ru.skill.cardAdd}
            onClick={() => {
              setReturnToAllCards(false)
              setAdding(true)
            }}
          />
        }
      >
        {ru.skill.cardsTitle}
      </SectionTitle>
      {card ? (
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-2 gap-1">
            <FlipTile
              wide
              flipped={revealed}
              color="var(--color-accent)"
              label={`${card.front}. ${revealed ? card.back : ru.skill.cardShow}`}
              onPress={() => {
                haptic()
                setRevealed((v) => !v)
              }}
              front={
                <>
                  <span className="text-caption font-semibold text-label-secondary">{ru.common.cards(due.length)}</span>
                  <span className="mt-auto line-clamp-2 text-title font-bold">{card.front}</span>
                  <span className="text-caption font-medium text-accent">{ru.skill.cardShow}</span>
                </>
              }
              back={
                <>
                  <span className="truncate text-caption text-label-secondary">{card.front}</span>
                  <span className="mt-auto line-clamp-3 text-body font-semibold">{card.back}</span>
                </>
              }
            />
          </div>
          {revealed && (
            <div className="flex gap-1">
              <Button variant="secondary" className="flex-1" onClick={() => void review(false)}>
                {ru.skill.cardForgot}
              </Button>
              <Button className="flex-1" onClick={() => void review(true)}>
                {ru.skill.cardRemember}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <Card padding={2} className="flex flex-col items-start gap-1.5">
          <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
            <Icon icon={Layers} size={20} />
          </span>
          <p className="text-body text-label-secondary">
            {skillCards.length > 0 ? ru.skill.cardsDone : ru.skill.cardsEmpty}
          </p>
          {skillCards.length === 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                setReturnToAllCards(false)
                setAdding(true)
              }}
            >
              <Icon icon={Plus} size={18} />
              {ru.skill.cardAdd}
            </Button>
          )}
        </Card>
      )}
      {skillCards.length > 0 && (
        <Button size="small" variant="ghost" className="w-full" onClick={() => setShowAllCards(true)}>
          {ru.skill.allCardsTitle} ({skillCards.length})
        </Button>
      )}

      <SectionTitle>{ru.skill.history}</SectionTitle>
      {history.length === 0 ? (
        <Card padding={2} className="flex flex-col items-start gap-1.5">
          <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
            <Icon icon={Play} size={20} />
          </span>
          <p className="text-body text-label-secondary">{ru.skill.historyEmpty}</p>
          {stage && (
            <Button variant="secondary" onClick={() => navigate(`/skill/${skill.id}/session`)}>
              <Icon icon={Play} size={18} />
              {ru.skills.startSession}
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-1">
          {history.slice(0, 8).map((s) => (
            <EntityTile
              key={s.id}
              wide={history.length === 1}
              flipped={false}
              color="var(--color-accent)"
              label={`${s.focus ?? ru.screens.session}. ${ru.skill.rating(s.rating)}`}
              leading={
                <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-caption font-bold text-accent">
                  {ru.skill.rating(s.rating)}
                </span>
              }
              title={s.focus ?? ru.screens.session}
              meta={<span className="truncate tabular-nums">{`${formatDate(s.date, year)} · ${ru.common.minutes(s.minutes)}`}</span>}
            />
          ))}
        </div>
      )}

      <Button variant="danger" className="w-full" onClick={() => setConfirmDelete(true)}>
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

      <Sheet
        open={adding}
        onClose={() => {
          setAdding(false)
          setReturnToAllCards(false)
        }}
        onBack={
          returnToAllCards
            ? () => {
                setAdding(false)
                setReturnToAllCards(false)
                setShowAllCards(true)
              }
            : undefined
        }
        label={ru.skill.cardAdd}
      >
        <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
          <h2 className="text-title font-bold">{ru.skill.cardAdd}</h2>
          <label className="flex flex-col gap-0.5">
            <span className="px-1 text-caption text-label-secondary">{ru.skill.cardFront}</span>
            <input className="field" value={front} onChange={(e) => setFront(e.target.value)} placeholder={ru.skill.cardFrontPlaceholder} />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="px-1 text-caption text-label-secondary">{ru.skill.cardBack}</span>
            <input className="field" value={back} onChange={(e) => setBack(e.target.value)} placeholder={ru.skill.cardBackPlaceholder} />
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
                <li key={c.id} className="flex items-center justify-between gap-2 rounded-card bg-inset p-1.5">
                  <div className="flex min-w-0 flex-1 flex-col break-words">
                    <span className="text-body font-semibold">{c.front}</span>
                    <span className="text-caption text-label-secondary">{c.back}</span>
                  </div>
                  <IconButton
                    icon={Trash2}
                    tone="danger"
                    iconSize={18}
                    label={ru.skill.deleteCard}
                    onClick={async () => {
                      await removeCard(c.id)
                      toast(ru.skill.deletedCard)
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              setShowAllCards(false)
              setReturnToAllCards(true)
              setAdding(true)
            }}
          >
            <Icon icon={Plus} size={18} />
            {ru.skill.cardAdd}
          </Button>
        </div>
      </Sheet>
    </Screen>
  )
}
