import { challenge, hash } from './security.js'
import { DEFAULT_SETTINGS, validateSettings, validTimezone } from './schedule.js'
import { ServiceError } from './transport.js'
import { sendWebPush } from './webpush.js'
import { createLinkedMessageHandler } from './linked-message.js'
import { createCallbackQueryHandler } from './callback-handler.js'
import { createTelegramPoller } from './polling.js'
import { createNotificationRunner, samePushSubscription } from './reminders.js';
import { PUBLIC_ERRORS } from './errors.js'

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

  const handleLinkedMessage = createLinkedMessageHandler({
    store,
    vault,
    pocketbase,
    telegram,
    coach,
    clock,
    sendBotMessage,
    authenticateLinkedUser,
  })
  const handleCallbackQuery = createCallbackQueryHandler({
    store,
    vault,
    pocketbase,
    telegram,
    clock,
    coach,
    sendBotMessage,
  })
  const pollUpdates = createTelegramPoller({
    store,
    telegram,
    configured,
    clock,
    handleCallbackQuery,
    handleLinkedMessage,
    sendBotMessage,
  })
  const runNotifications = createNotificationRunner({
    store,
    vault,
    pocketbase,
    telegram,
    configured,
    vapid,
    coach,
    sendPush,
    clock,
  })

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
        const bindingId = body?.bindingId;
        if (bindingId && store.users().some((other) => other.id !== session.id && other.push_subscription?.endpoint === sub.endpoint)) {
          return response(409, { error: "push-binding-conflict" });
        }
        if (bindingId != null && (typeof bindingId !== "string" || !/^[a-f0-9-]{36}$/i.test(bindingId)))
          throw new ServiceError("invalid-settings", 400);
        const user = { ...current, push_subscription: { endpoint: sub.endpoint, keys: { auth: sub.keys.auth, p256dh: sub.keys.p256dh }, bindingId: bindingId ?? null }, settings }
        store.put(user)
        return response(200, { ok: true, ownerId: session.id, bindingId: bindingId ?? null })
      }
      if (action === "push-subscription" && request.method === "DELETE") {
        const body = await request.json().catch(() => null);
        const current = store.get(session.id)
        if (samePushSubscription(current?.push_subscription, { ...body?.subscription, bindingId: body?.bindingId ?? null }))
          store.put({ ...current, push_subscription: null });
        return response(200, { ok: true });
      }
      if (action === "test-push" && request.method === "POST") {
        const current = store.get(session.id);
        if (!current?.push_subscription)
          throw new ServiceError("not-connected", 409);
        if (!vapid?.publicKey || !vapid?.privateKey)
          throw new ServiceError("server-unavailable", 503);
        try {
          if (!current.push_subscription.bindingId)
            throw new ServiceError("not-connected", 409);
          await sendPush(current.push_subscription, { ownerId: session.id, bindingId: current.push_subscription.bindingId, notification: {
            title: "Stride",
            body: "🔔 Тестовое уведомление с сервера Stride доставлено!",
            url: "/today"
          } }, vapid);
          return response(200, { ok: true });
        } catch (err) {
          if (err.status === 404 || err.status === 410 || err.code === "push-expired") {
            const fresh = store.get(session.id);
            if (samePushSubscription(current.push_subscription, fresh?.push_subscription)) {
              store.put({ ...fresh, push_subscription: null });
            }
            throw new ServiceError("push-expired", 410);
          }
          throw err;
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
  return { handle, pollUpdates, runNotifications }
}
