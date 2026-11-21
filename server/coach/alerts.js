/**
 * server/coach/alerts.js — оперативные Telegram-алерты владельцу (бюджет, 402, всплеск сбоев).
 * С дедупликацией через metadata-таблицу store, никогда не роняет запросы пользователей и не логирует секреты.
 */

export function createCoachAlerts({ telegram, store, chatId, now = () => Date.now(), log = console.error }) {
  const active = Boolean(telegram && store && chatId)

  async function sendOnce(key, text, cooldownMs) {
    if (!active) return false
    const metaKey = `coach_alert:${key}`
    const currentTime = now()
    const prev = Number(store.meta(metaKey) || 0)
    if (prev > 0 && currentTime - prev < cooldownMs) {
      return false
    }
    store.setMeta(metaKey, String(currentTime))
    try {
      await telegram('sendMessage', { chat_id: String(chatId), text })
      return true
    } catch {
      log(`[coach-alert] failed to deliver alert: ${key}`)
      return false
    }
  }

  return {
    isActive() {
      return active
    },

    async checkBudget(monthlyUsd, budgetUsd, monthKey) {
      if (!active || !Number.isFinite(budgetUsd) || budgetUsd <= 0) return false
      const ratio = monthlyUsd / budgetUsd
      if (ratio >= 1) {
        return sendOnce(
          `budget-100-${monthKey}`,
          `Stride Coach: достигнут 100% месячного бюджета ($${monthlyUsd.toFixed(2)} / $${budgetUsd.toFixed(2)}). Вызовы ИИ временно приостановлены.`,
          24 * 3_600_000,
        )
      }
      if (ratio >= 0.8) {
        return sendOnce(
          `budget-80-${monthKey}`,
          `Stride Coach: израсходовано ${Math.round(ratio * 100)}% месячного бюджета ($${monthlyUsd.toFixed(2)} / $${budgetUsd.toFixed(2)}).`,
          7 * 24 * 3_600_000,
        )
      }
      return false
    },

    async notifyCircuitOpen() {
      return sendOnce(
        'circuit-402',
        'Stride Coach: DeepSeek вернул 402 Payment Required. Включён предохранитель на 1 час, приложение переведено на локальные тексты.',
        6 * 3_600_000,
      )
    },

    async checkFailureSpike({ total, failures }) {
      if (!active || total < 5) return false
      const rate = failures / total
      if (rate >= 0.3) {
        return sendOnce(
          'failure-spike',
          `Stride Coach: всплеск сбоев/отказов валидатора за последний час — ${failures} из ${total} (${Math.round(rate * 100)}%).`,
          2 * 3_600_000,
        )
      }
      return false
    },
  }
}
