import {
  buildTelegramSnapshot,
  buildUndoMarkup,
  formatTelegramToday,
  isExplicitTelegramAction,
  parseTelegramCommand,
  supportsTelegramAction,
  telegramActionId,
  telegramCommandText,
} from './assistant.js'
import { applyTelegramCoachAction } from './assistant-actions.js'

export function createLinkedMessageHandler({
  store,
  vault,
  pocketbase,
  telegram,
  coach,
  clock,
  sendBotMessage,
  authenticateLinkedUser,
}) {
  const assistantLastRequest = new Map()

  return async function handleLinkedMessage(message, initialUser, updateId) {
    const chatId = String(message.chat.id)
    const command = parseTelegramCommand(message.text)
    const current = store.get(initialUser.id)
    if (!current || current.state !== 'linked' || current.chat !== chatId) return

    if (message.voice) {
      await sendBotMessage(chatId, telegramCommandText.voiceUnsupported)
      return
    }

    if (command === 'help') {
      await sendBotMessage(chatId, telegramCommandText.help)
      return
    }
    if (command === 'ai_on') {
      store.put({ ...current, settings: { ...current.settings, commands: true } })
      await sendBotMessage(chatId, telegramCommandText.enabled)
      return
    }
    if (command === 'ai_off') {
      store.put({ ...current, settings: { ...current.settings, commands: false } })
      await sendBotMessage(chatId, telegramCommandText.disabled)
      return
    }
    if (command === 'today') {
      try {
        const session = await authenticateLinkedUser(current)
        const records = await pocketbase.records(session)
        await sendBotMessage(chatId, formatTelegramToday(records, current.settings, clock()))
      } catch {
        await sendBotMessage(chatId, telegramCommandText.unavailable)
      }
      return
    }
    if (command) {
      await sendBotMessage(chatId, telegramCommandText.help)
      return
    }

    const text = typeof message.text === 'string' ? message.text.trim() : ''
    if (!text) return
    if (!current.settings?.commands) {
      await sendBotMessage(chatId, telegramCommandText.off)
      return
    }
    if (text.length > 400) {
      await sendBotMessage(chatId, telegramCommandText.tooLong)
      return
    }
    if (!coach || typeof coach.dispatch !== 'function') {
      await sendBotMessage(chatId, telegramCommandText.unavailable)
      return
    }

    const previousRequest = assistantLastRequest.get(current.id) ?? 0
    if (clock() - previousRequest < 2_500) {
      await sendBotMessage(chatId, telegramCommandText.wait)
      return
    }
    assistantLastRequest.set(current.id, clock())

    try {
      const session = await authenticateLinkedUser(current)
      const records = await pocketbase.records(session)
      const snapshot = buildTelegramSnapshot(records, current.settings, clock())
      const request = new Request('http://stride.internal/api/telegram/coach/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: [], snapshot, channel: 'telegram' }),
      })
      const coachResponse = await coach.dispatch(request, 'coach/chat', session)
      const body = await coachResponse.json().catch(() => ({}))

      if (!coachResponse.ok) {
        await sendBotMessage(
          chatId,
          body?.error === 'coach-consent-required'
            ? telegramCommandText.needConsent
            : telegramCommandText.unavailable,
        )
        return
      }
      if (body?.crisis) {
        await sendBotMessage(chatId, telegramCommandText.crisis)
        return
      }

      const proposals = Array.isArray(body?.proposals) ? body.proposals : []
      const supported = proposals.filter((proposal) => supportsTelegramAction(proposal?.action))
      const directRequest = isExplicitTelegramAction(text)
      if (directRequest && proposals.length > 0 && supported.length === proposals.length) {
        const latestUser = store.get(current.id)
        if (
          !latestUser ||
          latestUser.state !== 'linked' ||
          latestUser.chat !== chatId ||
          !latestUser.settings?.commands
        ) {
          await sendBotMessage(chatId, telegramCommandText.disabled)
          return
        }

        const completed = []
        const failed = []
        const undoRows = []
        let currentRecords = records
        for (const [index, proposal] of supported.entries()) {
          try {
            const result = await applyTelegramCoachAction({
              rawAction: proposal.action,
              idempotencyId: telegramActionId(current.id, updateId, index),
              records: currentRecords,
              session,
              pocketbase,
              clock,
              timezone: latestUser.settings?.timezone,
            })
            if (!result.ok) {
              failed.push(String(proposal.title ?? '').slice(0, 60))
              continue
            }
            completed.push(String(proposal.title ?? proposal.ctaLabel ?? 'Действие').slice(0, 60))
            undoRows.push(...buildUndoMarkup(current.id, result.undo, store, clock()).inline_keyboard)
            try {
              currentRecords = await pocketbase.records(session)
            } catch {
              failed.push('refresh')
              break
            }
          } catch {
            failed.push(String(proposal.title ?? '').slice(0, 60))
          }
        }

        if (completed.length > 0) {
          const lines = completed.map((title) => `• ${title}`).join('\n')
          const suffix = failed.length ? `\n\n${telegramCommandText.autoPartial}` : ''
          await sendBotMessage(
            chatId,
            `${telegramCommandText.autoApplied}\n${lines}${suffix}`,
            undoRows.length ? { inline_keyboard: undoRows } : null,
          )
          return
        }
        await sendBotMessage(chatId, failed.length ? telegramCommandText.stale : telegramCommandText.noAction)
        return
      }

      let reply = typeof body?.reply === 'string' && body.reply.trim()
        ? body.reply.trim()
        : telegramCommandText.unavailable
      if (proposals.length > 0 && supported.length === 0) {
        reply += `\n\n${telegramCommandText.openApp}`
      } else if (directRequest && proposals.length > supported.length) {
        reply += `\n\n${telegramCommandText.openApp}`
      } else if (directRequest || supported.length > 0) {
        reply += `\n\n${telegramCommandText.noAction}`
      }
      await sendBotMessage(chatId, reply)
    } catch {
      await sendBotMessage(chatId, telegramCommandText.unavailable).catch(() => {})
    }
  }
}
