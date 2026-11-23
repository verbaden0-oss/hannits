import { executeCallbackAction, parseCallbackData } from './callbacks.js'
import { buildUndoMarkup, telegramCommandText } from './assistant.js'
import { applyTelegramCoachAction, undoTelegramCoachAction } from './assistant-actions.js'
import { ServiceError } from './transport.js'

export function createCallbackQueryHandler({ store, vault, pocketbase, telegram, clock, coach, sendBotMessage }) {
  return async function handleCallbackQuery(cb) {
    if (!cb?.id) return
    const chat = cb.message?.chat
    if (chat?.type !== 'private' || cb.from?.id !== chat.id) return
    const chatId = String(chat.id)
    const messageId = cb.message?.message_id
    const safeAnswer = async (text) => {
      try { await telegram('answerCallbackQuery', { callback_query_id: cb.id, text }) } catch { /* ignore */ }
    }
    const clearButtons = async (badge) => {
      if (!messageId) return
      if (badge && typeof cb.message?.text === 'string' && cb.message.text.length > 0) {
        try {
          await telegram('editMessageText', {
            chat_id: chatId,
            message_id: messageId,
            text: `${cb.message.text}\n\n${badge}`,
            reply_markup: { inline_keyboard: [] },
          })
          return
        } catch { /* fallback to reply_markup clear */ }
      }
      try {
        await telegram('editMessageReplyMarkup', {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: { inline_keyboard: [] },
        })
      } catch { /* ignore */ }
    }

    const user = store.getByChat(chatId)
    if (!user || user.state !== 'linked') {
      await safeAnswer('Чат не подключён к Stride')
      return
    }
    const action = parseCallbackData(cb.data, user.id, store, clock())
    if (!action) {
      await safeAnswer('Кнопка устарела')
      await clearButtons(null)
      return
    }
    if (action.kind === 'coach') {
      if (action.op === 'cancel') {
        store.removeCallback?.(action.id, user.id)
        await safeAnswer(telegramCommandText.cancelled)
        await clearButtons(telegramCommandText.cancelled)
        return
      }
      if (action.op === 'apply' && !user.settings?.commands) {
        store.removeCallback?.(action.id, user.id)
        await safeAnswer(telegramCommandText.disabled)
        await clearButtons(telegramCommandText.disabled)
        return
      }
      try {
        const session = await pocketbase.authenticate(vault.decrypt(user.credential))
        if (session.id !== user.id) throw new ServiceError('auth-required', 401)
        const fresh = store.get(user.id)
        if (!fresh || fresh.state !== 'linked' || fresh.chat !== chatId) {
          await safeAnswer('Чат не подключён к Stride')
          return
        }
        if (action.op === 'apply' && !fresh.settings?.commands) {
          store.removeCallback?.(action.id, user.id)
          await safeAnswer(telegramCommandText.disabled)
          await clearButtons(telegramCommandText.disabled)
          return
        }
        store.put({ ...fresh, credential: vault.encrypt(session.token) })
        const records = await pocketbase.records(session)

        if (action.op === 'apply') {
          const result = await applyTelegramCoachAction({
            rawAction: action.action,
            idempotencyId: action.id,
            records,
            session,
            pocketbase,
            clock,
            timezone: fresh.settings?.timezone,
          })
          if (!result.ok) {
            store.removeCallback?.(action.id, user.id)
            await safeAnswer(telegramCommandText.stale)
            await clearButtons(telegramCommandText.stale)
            return
          }

          store.removeCallback?.(action.id, user.id)
          const undoMarkup = buildUndoMarkup(user.id, result.undo, store, clock())
          const confirmation = `${telegramCommandText.applied}${action.label ? `\n${action.label}` : ''}`
          await safeAnswer(telegramCommandText.applied)
          try {
            await telegram('editMessageText', {
              chat_id: chatId,
              message_id: messageId,
              text: `${cb.message?.text ?? ''}\n\n${confirmation}`,
              reply_markup: undoMarkup,
            })
          } catch {
            await sendBotMessage(chatId, confirmation, undoMarkup).catch(() => {})
          }
          return
        }

        if (action.op === 'undo') {
          const result = await undoTelegramCoachAction({
            undo: action.undo,
            records,
            session,
            pocketbase,
            clock,
          })
          if (!result.ok) {
            store.removeCallback?.(action.id, user.id)
            await safeAnswer(telegramCommandText.stale)
            await clearButtons(telegramCommandText.stale)
            return
          }
          store.removeCallback?.(action.id, user.id)
          await safeAnswer(telegramCommandText.undone)
          await clearButtons(telegramCommandText.undone)
          return
        }
      } catch (error) {
        if (error?.code === 'auth-required') {
          await safeAnswer(telegramCommandText.authRequired)
        } else {
          await safeAnswer(telegramCommandText.unavailable)
        }
        return
      }
    }
    try {
      const session = await pocketbase.authenticate(vault.decrypt(user.credential))
      if (session.id !== user.id) throw new ServiceError('auth-required', 401)
      const fresh = store.get(user.id)
      if (!fresh || fresh.state !== 'linked' || fresh.chat !== chatId) {
        await safeAnswer('Чат не подключён к Stride')
        return
      }
      store.put({ ...fresh, credential: vault.encrypt(session.token) })
      const records = await pocketbase.records(session)
      const result = await executeCallbackAction({ action, user: fresh, session, records, pocketbase, clock })
      await safeAnswer(result.alert)
      await clearButtons(result.ok ? result.badge : null)
      if (result.ok && result.outcome) {
        try { coach?.recordTgAction?.(user.id, result.outcome) } catch { /* ignore telemetry errors */ }
      }
    } catch (error) {
      if (error?.code === 'auth-required') {
        await safeAnswer('Нужно переподключить Stride в профиле')
      } else {
        await safeAnswer('Не удалось сохранить — отметь в приложении')
      }
    }
  }
}
