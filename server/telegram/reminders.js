import { selectReminders } from './schedule.js'
import { buildReminderReplyMarkup } from './callbacks.js'
import { sendWebPush } from './webpush.js'
import { PUBLIC_ERRORS } from './errors.js'
import { ServiceError } from './transport.js'

export function samePushSubscription(a, b) {
  return Boolean(a?.endpoint && a.keys?.p256dh && a.keys?.auth && a.endpoint === b?.endpoint && a.keys.p256dh === b.keys?.p256dh && a.keys.auth === b.keys?.auth && (a.bindingId ?? null) === (b.bindingId ?? null));
}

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
        const settingsMatch = (fresh) => fresh?.id === user.id && JSON.stringify(fresh.settings) === JSON.stringify(user.settings);
        const chatBound = (fresh) => configured && user.state === "linked" && Boolean(user.chat) && fresh?.id === user.id && fresh.state === "linked" && fresh.chat === user.chat;
        const pushMatches = (fresh) => vapid?.publicKey && vapid?.privateKey && user.push_subscription?.bindingId && fresh?.id === user.id && samePushSubscription(user.push_subscription, fresh.push_subscription);
        const pushBound = (fresh) => pushMatches(fresh) && (
          typeof store.hasOtherPushEndpoint === 'function'
            ? !store.hasOtherPushEndpoint(user.id, user.push_subscription.endpoint)
            : !store.users().some((other) => other.id !== user.id && other.push_subscription?.endpoint === user.push_subscription.endpoint)
        );
        let credential = user.credential;
        try {
          const session = await pocketbase.authenticate(vault.decrypt(user.credential))
          if (session.id !== user.id) throw new ServiceError('auth-required', 401)
          // Refresh only the credential, never overwrite settings/disconnection changed during await.
          const current = store.get(user.id)
          if (!settingsMatch(current) || current.credential !== credential || !chatBound(current) && !pushMatches(current)) continue
          credential = vault.encrypt(session.token)
          store.put({ ...current, credential });
          const records = await pocketbase.records(session)
          const riskWindows = coach && typeof coach.getRiskWindows === 'function' ? coach.getRiskWindows(user.id) : []
          const reminders = selectReminders(records, current.settings, clock(), { riskWindows })
          store.skipRetries(user.id, reminders.map((reminder) => reminder.key), clock())
          for (const reminder of reminders) {
            const latest = store.get(user.id)
            if (
              !settingsMatch(latest) ||
              !chatBound(latest) && !pushBound(latest)
            ) break
            if (!store.claim(user.id, reminder.key, clock())) continue
            try {
              let deliveredTelegram = false
              let deliveredPush = false
              let telegramError = null;
              let pushError = null;
              let personalizedReminder = reminder;
              let canDeliver = () => true;
              const forChannel = () => {
                try {
                  return canDeliver() ? personalizedReminder : reminder;
                } catch {
                  return reminder;
                }
              };
              if (coach && typeof coach.personalizePush === "function") {
                try {
                  const personalized = await coach.personalizePush(user.id, reminder, records, current.settings);
                  if (personalized) {
                    if (typeof personalized.canDeliver === "function")
                      canDeliver = personalized.canDeliver;
                    personalizedReminder = {
                      ...reminder,
                      title: personalized.title || reminder.title,
                      body: personalized.body || reminder.body,
                      text: personalized.text || `${personalized.title}
${personalized.body}`
                    };
                  }
                } catch {}
              }
              const beforeChat = store.get(user.id);
              if (settingsMatch(beforeChat) && chatBound(beforeChat)) {
                try {
                  const effectiveReminder = forChannel();
                  const replyMarkup = buildReminderReplyMarkup(effectiveReminder, user.id, store, clock());
                  await telegram("sendMessage", {
                    chat_id: beforeChat.chat,
                    text: effectiveReminder.text,
                    ...replyMarkup ? { reply_markup: replyMarkup } : {}
                  });
                  deliveredTelegram = true;
                } catch (err) {
                  telegramError = err;
                }
              }
              const beforePush = store.get(user.id);
              if (settingsMatch(beforePush) && pushBound(beforePush)) {
                try {
                  const effectiveReminder = forChannel();
                  await sendPush(beforePush.push_subscription, { ownerId: user.id, bindingId: beforePush.push_subscription.bindingId, notification: {
                    title: effectiveReminder.title || "Stride",
                    body: effectiveReminder.body || effectiveReminder.text.replace(/^Stride \u00B7 /, ""),
                    url: effectiveReminder.url || "/today",
                    tag: effectiveReminder.tag || effectiveReminder.key
                  } }, vapid);
                  deliveredPush = true;
                } catch (err) {
                  pushError = err;
                }
              }
              const fresh = store.get(user.id);
              const sameChat = chatBound(fresh);
              const samePush = (pushError || deliveredPush) && pushBound(fresh);
              let lastError = sameChat ? telegramError : null
              if (samePush && pushError) {
                if (pushError.status === 404 || pushError.status === 410 || pushError.code === "push-expired") {
                  store.put({ ...fresh, push_subscription: null });
                  lastError = new ServiceError("push-expired", 410);
                } else {
                  lastError ??= pushError;
                }
              }

              if (deliveredTelegram || deliveredPush) {
                store.finish(user.id, reminder.key, "sent", clock());
                if (fresh?.error && (deliveredTelegram && sameChat || deliveredPush && samePush)) {
                  store.put({ ...store.get(user.id), error: null });
                }
              } else if (lastError && settingsMatch(fresh)) {
                throw lastError;
              } else {
                store.finish(user.id, reminder.key, "skipped", clock());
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
        } catch (error) {
          const current = store.get(user.id)
          // Also removes stored chat/credentials when the underlying account is deleted.
          if (current?.id !== user.id || current.credential !== credential)
            continue;
          if (error?.code === "auth-required")
            store.remove(user.id);
          else if (settingsMatch(current)) {
            store.put({
              ...current,
              error: PUBLIC_ERRORS.has(error?.code) ? error.code : "server-unavailable",
              state: error?.code === "bot-blocked" ? "blocked" : current.state
            });
          }
        }
        if (Number(store.meta('backoff') ?? 0) > clock()) break
      }
    } finally {
      scheduling = false
    }
  }
}
