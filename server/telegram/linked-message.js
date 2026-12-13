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
    const linked = () => {
      const user = store.get(initialUser.id);
      return user?.id === initialUser.id && user.state === "linked" && user.chat === chatId ? user : null;
    };
    const current = linked()
    if (!current)
      return;
    const send = async (...args) => {
      if (linked())
        return sendBotMessage(chatId, ...args);
    };

    if (message.voice) {
      await send(telegramCommandText.voiceUnsupported)
      return
    }

    if (command === 'help') {
      await send(telegramCommandText.help)
      return
    }
    if (command === 'ai_on') {
      store.put({ ...current, settings: { ...current.settings, commands: true } })
      await send(telegramCommandText.enabled)
      return
    }
    if (command === 'ai_off') {
      store.put({ ...current, settings: { ...current.settings, commands: false } })
      await send(telegramCommandText.disabled)
      return
    }
    if (command === 'today') {
      try {
        const session = await authenticateLinkedUser(current)
        if (!linked())
          return;
        const records = await pocketbase.records(session)
        await send(formatTelegramToday(records, current.settings, clock()))
      } catch {
        await send(telegramCommandText.unavailable)
      }
      return
    }
    if (command) {
      await send(telegramCommandText.help)
      return
    }

    const text = typeof message.text === 'string' ? message.text.trim() : ''
    if (!text) return
    if (!current.settings?.commands) {
      await send(telegramCommandText.off)
      return
    }
    if (text.length > 400) {
      await send(telegramCommandText.tooLong)
      return
    }
    if (!coach || typeof coach.dispatch !== 'function') {
      await send(telegramCommandText.unavailable)
      return
    }

    const previousRequest = assistantLastRequest.get(current.id) ?? 0
    if (clock() - previousRequest < 2_500) {
      await send(telegramCommandText.wait)
      return
    }
    assistantLastRequest.set(current.id, clock())

    try {
      const session = await authenticateLinkedUser(current)
      if (!linked()?.settings?.commands)
        return;
      const records = await pocketbase.records(session)
      if (!linked()?.settings?.commands)
        return;
      const snapshot = buildTelegramSnapshot(records, current.settings, clock())
      const request = new Request('http://stride.internal/api/telegram/coach/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: [], snapshot, channel: 'telegram' }),
      })
      const coachResponse = await coach.dispatch(request, 'coach/chat', session)
      const body = await coachResponse.json().catch(() => ({}))

      if (!linked()?.settings?.commands)
        return;
      if (!coachResponse.ok) {
        await send(body?.error === "coach-consent-required" ? telegramCommandText.needConsent : telegramCommandText.unavailable);
        return;
      }
      if (body?.crisis) {
        await send(telegramCommandText.crisis);
        return;
      }

      const proposals = Array.isArray(body?.proposals) ? body.proposals : []
      const supported = proposals.filter((proposal) => supportsTelegramAction(proposal?.action))
      const directRequest = isExplicitTelegramAction(text)
      if (directRequest && proposals.length > 0 && supported.length === proposals.length) {

        const completed = []
        const failed = []
        const undoRows = []
        let currentRecords = records
        for (const [index, proposal] of supported.entries()) {
          const latestUser = linked();
          if (!latestUser?.settings?.commands)
            return;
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
            if (!linked()?.settings?.commands)
              return;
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

        if (!linked()?.settings?.commands)
          return;
        if (completed.length > 0) {
          const lines = completed.map((title) => `• ${title}`).join(`
`);
          const suffix = failed.length ? `

${telegramCommandText.autoPartial}` : "";
          await send(`${telegramCommandText.autoApplied}
${lines}${suffix}`, undoRows.length ? { inline_keyboard: undoRows } : null);
          return;
        }
        await send(failed.length ? telegramCommandText.stale : telegramCommandText.noAction)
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
      await send(reply)
    } catch {
      await send(telegramCommandText.unavailable).catch(() => {})
    }
  }
}
