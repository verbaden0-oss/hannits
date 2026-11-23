import { selectReminders } from './schedule.js'
import { buildReminderReplyMarkup } from './callbacks.js'
import { sendWebPush } from './webpush.js'
import { PUBLIC_ERRORS } from './errors.js'
import { ServiceError } from './transport.js'

export function createNotificationRunner({
  store,
  vault,
  pocketbase,
  telegram,
  configured,
  vapid,
  coach,
  sendPush = sendWebPush,
  clock,
}) {
  let scheduling = false

  return async function runNotifications() {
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
            if (
              !latest ||
              (latest.chat !== current.chat && latest.state !== 'linked' && !latest.push_subscription) ||
              JSON.stringify(latest.settings) !== JSON.stringify(current.settings)
            ) break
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
                    lastError = Object.assign(new Error('Push subscription expired'), {
                      code: 'push-expired',
                      status: err.status,
                    })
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
              const resultCode = error?.code === 'push-expired'
                ? 'push-expired'
                : (PUBLIC_ERRORS.has(error?.code) ? error.code : 'server-unavailable')
              store.finish(
                user.id,
                reminder.key,
                error?.code === 'rate-limited' ? 'retry' : 'failed',
                clock() + (error?.retryAfter || 60) * 1000,
                resultCode,
                clock(),
              )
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
          else if (current) {
            store.put({
              ...current,
              error: PUBLIC_ERRORS.has(error?.code) ? error.code : 'server-unavailable',
              state: error?.code === 'bot-blocked' ? 'blocked' : current.state,
            })
          }
        }
        if (Number(store.meta('backoff') ?? 0) > clock()) break
      }
    } finally {
      scheduling = false
    }
  }
}
