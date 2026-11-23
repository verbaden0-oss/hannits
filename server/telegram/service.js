import { challenge, hash } from './security.js'
import { DEFAULT_SETTINGS, selectReminders, validateSettings, validTimezone } from './schedule.js'
import { buildReminderReplyMarkup, executeCallbackAction, parseCallbackData } from './callbacks.js'
import { ServiceError } from './transport.js'
import { sendWebPush } from './webpush.js'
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
import { applyTelegramCoachAction, undoTelegramCoachAction } from './assistant-actions.js'

const PUBLIC_ERRORS = new Set(['auth-required', 'server-unavailable', 'bot-unavailable', 'bot-blocked',
  'not-connected', 'rate-limited', 'invalid-settings', 'delivery-uncertain', 'telegram-error', 'record-limit', 'push-failed', 'push-expired',
  'coach-disabled', 'coach-consent-required', 'coach-unavailable', 'coach-rate-limited', 'coach-budget-exceeded', 'coach-blocked', 'coach-bad-output'])

function isValidPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 500) return false
  try {
    const url = new URL(endpoint)
    if (url.protocol !== 'https:') return false
    const host = url.hostname.toLowerCase()
    return host === 'web.push.apple.com' ||
      host === 'fcm.googleapis.com' ||
      host === 'updates.push.services.mozilla.com' ||
      host.endsWith('.notify.windows.com')
  } catch {
    return false
  }
}

export function createService({ store, vault, pocketbase, telegram, configured, vapid, coach, sendPush = sendWebPush, clock = () => Date.now(), version = '0.1.0' }) {
  let polling = false
  let scheduling = false
  const assistantLastRequest = new Map()
  function userWithSession(session, settings) {
    const previous = store.get(session.id)
    return previous ? { ...previous, credential: vault.encrypt(session.token) } : {
      id: session.id, credential: vault.encrypt(session.token), chat: null,
      settings: settings ?? { ...DEFAULT_SETTINGS }, state: 'unlinked', error: null, tested_at: 0,
      push_subscription: null,
    }
  }
  function status(user) {
    return { configured, initialized: Boolean(user), connected: Boolean(user?.chat), state: user?.state ?? 'unlinked',
      settings: { ...DEFAULT_SETTINGS, ...(user?.settings ?? {}) }, error: user?.error ?? null, hasPush: Boolean(user?.push_subscription) }
  }
  const response = (code, body) => Response.json(body, { status: code, headers: { 'Cache-Control': 'no-store' } })

  async function sendBotMessage(chatId, text, replyMarkup = null) {
    await telegram('sendMessage', {
      chat_id: String(chatId),
      text: String(text).slice(0, 3900),
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    })
  }

  async function authenticateLinkedUser(user) {
    const session = await pocketbase.authenticate(vault.decrypt(user.credential))
    if (session.id !== user.id) throw new ServiceError('auth-required', 401)
    const current = store.get(user.id)
    if (current) store.put({ ...current, credential: vault.encrypt(session.token) })
    return session
  }

  async function handleLinkedMessage(message, initialUser, updateId) {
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
        if (!latestUser || latestUser.state !== 'linked' || latestUser.chat !== chatId ||
          !latestUser.settings?.commands) {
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
          await sendBotMessage(chatId, `${telegramCommandText.autoApplied}\n${lines}${suffix}`,
            undoRows.length ? { inline_keyboard: undoRows } : null)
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

  async function handle(request) {
    try {
      const url = new URL(request.url)
      const action = url.pathname.replace(/^\/api\/telegram\/?/, '')
      if (action === 'health' && request.method === 'GET') {
        const features = ['webpush']
        if (coach) features.push('coach')
        return response(200, { ok: true, version, features, webpushConfigured: Boolean(vapid?.publicKey && vapid?.privateKey) })
      }
      if (action.startsWith('coach/')) {
        const session = await pocketbase.authenticate((request.headers.get('Authorization') ?? '').replace(/^Bearer /i, ''))
        return coach ? await coach.dispatch(request, action, session) : response(503, { error: 'coach-disabled' })
      }
      if (!['status', 'history', 'link', 'settings', 'test', 'connection', 'push-subscription', 'test-push'].includes(action)) return response(404, { error: 'not-found' })
      const session = await pocketbase.authenticate((request.headers.get('Authorization') ?? '').replace(/^Bearer /i, ''))
      if (action === 'push-subscription' && request.method === 'POST') {
        const body = await request.json().catch(() => null)
        const sub = body?.subscription ?? body
        if (!sub || typeof sub !== 'object' || !isValidPushEndpoint(sub.endpoint)) throw new ServiceError('invalid-settings', 400)
        if (!sub.keys || typeof sub.keys !== 'object' || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string') {
          throw new ServiceError('invalid-settings', 400)
        }
        if (body?.timezone !== undefined && !validTimezone(body.timezone)) {
          throw new ServiceError('invalid-settings', 400)
        }
        const current = store.get(session.id) ?? userWithSession(session)
        const tz = typeof body?.timezone === 'string' && body.timezone ? body.timezone : current.settings?.timezone
        const settings = tz ? { ...current.settings, timezone: tz } : current.settings
        const user = { ...current, push_subscription: sub, settings }
        store.put(user)
        return response(200, { ok: true })
      }
      if (action === 'test-push' && request.method === 'POST') {
        const current = store.get(session.id)
        if (!current?.push_subscription) throw new ServiceError('not-connected', 409)
        if (!vapid?.publicKey || !vapid?.privateKey) throw new ServiceError('server-unavailable', 503)
        try {
          await sendPush(current.push_subscription, {
            title: 'Stride',
            body: '🔔 Тестовое уведомление с сервера Stride доставлено!',
            url: '/today'
          }, vapid)
          return response(200, { ok: true })
        } catch (err) {
          if (err.status === 404 || err.status === 410 || err.code === 'push-expired') {
            const fresh = store.get(session.id)
            if (fresh) store.put({ ...fresh, push_subscription: null })
            throw new ServiceError('push-expired', 410)
          }
          throw err
        }
      }
      // History stays readable if sending is temporarily disabled. Identity comes only from the verified session.
      if (action === 'history') {
        if (request.method !== 'GET') return response(405, { error: 'method-not-allowed' })
        return response(200, { items: store.history(session.id) })
      }
      if (!configured) return response(503, { error: 'bot-unavailable' })
      const existing = store.get(session.id)
      if (action === 'status' && request.method === 'GET') {
        if (existing) store.put(userWithSession(session))
        return response(200, status(existing))
      }
      if (action === 'connection' && request.method === 'DELETE') {
        store.remove(session.id)
        return response(200, status(null))
      }
      if (action === 'settings' && request.method === 'PUT') {
        const settings = validateSettings(await request.json().catch(() => null))
        if (!settings) throw new ServiceError('invalid-settings', 400)
        const user = { ...userWithSession(session), settings }
        store.put(user)
        return response(200, status(user))
      }
      if (action === 'link' && request.method === 'POST') {
        if (store.pendingExpiry(session.id) > clock() + 570_000) throw new ServiceError('rate-limited', 429, 30)
        const settings = validateSettings(await request.json().catch(() => null))
        if (!settings) throw new ServiceError('invalid-settings', 400)
        const me = await telegram('getMe', {})
        if (!/^[A-Za-z0-9_]{5,32}$/.test(me.username ?? '')) throw new ServiceError('bot-unavailable')
        const value = challenge()
        const expires = clock() + 600_000
        // Changing the account binding requires an explicit disconnect first.
        const latest = store.get(session.id)
        if (latest?.chat && latest.state === 'linked') return response(409, { error: 'already-connected' })
        const user = { ...userWithSession(session, settings), settings }
        store.link(user, hash(value), expires)
        return response(200, { ...status(user), link: `https://t.me/${me.username}?start=${value}`, expires })
      }
      if (action === 'test' && request.method === 'POST') {
        if (!existing?.chat || existing.state !== 'linked') throw new ServiceError('not-connected', 409)
        if (clock() - existing.tested_at < 30_000) throw new ServiceError('rate-limited', 429, 30)
        store.put({ ...userWithSession(session), tested_at: clock() })
        await telegram('sendMessage', { chat_id: existing.chat, text: 'Stride · проверка уведомлений\nЛичный чат подключён. Напоминания будут приходить сюда.' })
        return response(200, { ok: true })
      }
      return response(405, { error: 'method-not-allowed' })
    } catch (error) {
      const code = PUBLIC_ERRORS.has(error?.code) ? error.code : 'server-unavailable'
      return response(error instanceof ServiceError ? error.status : 503, { error: code })
    }
  }
  async function handleCallbackQuery(cb) {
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
  async function pollUpdates() {
    if (polling || !configured || !store.hasWork(clock()) || Number(store.meta('backoff') ?? 0) > clock()) return
    polling = true
    try {
      const updates = await telegram('getUpdates', {
        offset: Number(store.meta('offset') ?? 0), timeout: 15, limit: 50,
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
            await telegram('sendMessage', { chat_id: String(message.chat.id), text: bound
              ? telegramCommandText.linked
              : 'Ссылка недействительна или истекла. Откройте новую ссылку из своего профиля Stride.' })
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
    } finally { polling = false }
  }
  async function runNotifications() {
    if (scheduling || (!configured && !vapid) || Number(store.meta('backoff') ?? 0) > clock()) return
    scheduling = true
    try {
      store.clean(clock())
      for (const user of store.users()) {
        try {
          const session = await pocketbase.authenticate(vault.decrypt(user.credential))
          if (session.id !== user.id) throw new ServiceError('auth-required', 401)
          // Refresh only the credential, never overwrite settings/disconnection changed during await.
          const current = store.get(user.id)
          if ((!current?.chat || current.state !== 'linked') && !current?.push_subscription) continue
          store.put({ ...current, credential: vault.encrypt(session.token) })
          const records = await pocketbase.records(session)
          const riskWindows = coach && typeof coach.getRiskWindows === 'function' ? coach.getRiskWindows(user.id) : []
          const reminders = selectReminders(records, current.settings, clock(), { riskWindows })
          store.skipRetries(user.id, reminders.map((reminder) => reminder.key), clock())
          let sentAny = false
          for (const reminder of reminders) {
            const latest = store.get(user.id)
            if (!latest || (latest.chat !== current.chat && latest.state !== 'linked' && !latest.push_subscription) ||
              JSON.stringify(latest.settings) !== JSON.stringify(current.settings)) break
            if (!store.claim(user.id, reminder.key, clock())) continue
            try {
              let deliveredTelegram = false
              let deliveredPush = false
              let lastError = null

              let effectiveReminder = reminder
              if (coach && typeof coach.personalizePush === 'function') {
                try {
                  const personalized = await coach.personalizePush(user.id, reminder, records, current.settings)
                  if (personalized) {
                    effectiveReminder = {
                      ...reminder,
                      title: personalized.title || reminder.title,
                      body: personalized.body || reminder.body,
                      text: personalized.text || `${personalized.title}\n${personalized.body}`,
                    }
                  }
                } catch {
                  // При любой ошибке или таймауте используется шаблон
                }
              }

              if (latest.chat && latest.state === 'linked') {
                try {
                  const replyMarkup = buildReminderReplyMarkup(effectiveReminder, user.id, store, clock())
                  await telegram('sendMessage', {
                    chat_id: latest.chat,
                    text: effectiveReminder.text,
                    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
                  })
                  deliveredTelegram = true
                } catch (err) {
                  lastError = err
                }
              }

              if (latest.push_subscription && vapid?.publicKey && vapid?.privateKey) {
                try {
                  await sendPush(latest.push_subscription, {
                    title: effectiveReminder.title || 'Stride',
                    body: effectiveReminder.body || effectiveReminder.text.replace(/^Stride · /, ''),
                    url: effectiveReminder.url || '/today',
                    tag: effectiveReminder.tag || effectiveReminder.key,
                  }, vapid)
                  deliveredPush = true
                } catch (err) {
                  console.error('Web Push delivery error:', err.message)
                  if (err.status === 404 || err.status === 410 || err.code === 'push-expired') {
                    const fresh = store.get(user.id)
                    if (fresh) store.put({ ...fresh, push_subscription: null })
                    lastError = Object.assign(new Error('Push subscription expired'), { code: 'push-expired', status: err.status })
                  } else if (!lastError) {
                    lastError = err
                  }
                }
              }

              if (deliveredTelegram || deliveredPush) {
                store.finish(user.id, reminder.key, 'sent', clock())
                sentAny = true
              } else if (lastError) {
                throw lastError
              }
            } catch (error) {
              const resultCode = error?.code === 'push-expired' ? 'push-expired'
                : (PUBLIC_ERRORS.has(error?.code) ? error.code : 'server-unavailable')
              store.finish(user.id, reminder.key, error?.code === 'rate-limited' ? 'retry' : 'failed',
                clock() + (error?.retryAfter || 60) * 1000,
                resultCode, clock())
              store.skipRetries(user.id, reminders.map((item) => item.key), clock())
              if (error?.code === 'rate-limited') store.setMeta('backoff', clock() + error.retryAfter * 1000)
              throw error
            }
          }
          const refreshed = store.get(user.id)
          if (refreshed && sentAny) store.put({ ...refreshed, error: null })
        } catch (error) {
          const current = store.get(user.id)
          // Also removes stored chat/credentials when the underlying account is deleted.
          if (error?.code === 'auth-required') store.remove(user.id)
          else if (current) store.put({ ...current, error: PUBLIC_ERRORS.has(error?.code) ? error.code : 'server-unavailable',
            state: error?.code === 'bot-blocked' ? 'blocked' : current.state })
        }
        if (Number(store.meta('backoff') ?? 0) > clock()) break
      }
    } finally { scheduling = false }
  }
  return { handle, pollUpdates, runNotifications }
}
