import { hash } from './security.js'
import { telegramCommandText } from './assistant.js'
import { ServiceError } from './transport.js'
import { PUBLIC_ERRORS } from './errors.js'

export function createTelegramPoller({
  store,
  telegram,
  configured,
  clock,
  handleCallbackQuery,
  handleLinkedMessage,
  sendBotMessage,
}) {
  let polling = false

  return async function pollUpdates() {
    if (polling || !configured || !store.hasWork(clock()) || Number(store.meta('backoff') ?? 0) > clock()) return
    polling = true
    try {
      const updates = await telegram('getUpdates', {
        offset: Number(store.meta('offset') ?? 0),
        timeout: 15,
        limit: 50,
        allowed_updates: ['message', 'callback_query'],
      })
      if (!Array.isArray(updates)) throw new ServiceError('telegram-error')
      for (const update of updates) {
        if (update.callback_query) {
          store.setMeta('offset', update.update_id + 1)
          await handleCallbackQuery(update.callback_query)
          continue
        }
        const message = update.message
        const text = message?.text ?? ''
        const match = /^\/start(?:@[A-Za-z0-9_]+)? ([A-Za-z0-9_-]{32})$/.exec(text)
        const privateSelf = message?.chat?.type === 'private' && message.from?.id === message.chat.id
        if (privateSelf && match) {
          const bound = store.bind(hash(match[1]), String(message.chat.id), clock())
          // A durable offset prevents replay after a successful binding.
          store.setMeta('offset', update.update_id + 1)
          try {
            await telegram('sendMessage', {
              chat_id: String(message.chat.id),
              text: bound
                ? telegramCommandText.linked
                : 'Ссылка недействительна или истекла. Откройте новую ссылку из своего профиля Stride.',
            })
          } catch { /* Binding is durable. Confirmation can be tested from the profile. */ }
        } else if (privateSelf) {
          store.setMeta('offset', update.update_id + 1)
          const user = store.getByChat(String(message.chat.id))
          if (user?.state === 'linked') {
            try {
              await handleLinkedMessage(message, user, update.update_id)
            } catch {
              await sendBotMessage(message.chat.id, telegramCommandText.unavailable).catch(() => {})
            }
          }
        } else {
          store.setMeta('offset', update.update_id + 1)
        }
      }
    } catch (error) {
      store.setMeta('backoff', clock() + (error?.retryAfter || 30) * 1000)
      // Only stable codes; never include upstream request URLs.
      console.error('Telegram poll:', PUBLIC_ERRORS.has(error?.code) ? error.code : 'server-unavailable')
    } finally {
      polling = false
    }
  }
}
