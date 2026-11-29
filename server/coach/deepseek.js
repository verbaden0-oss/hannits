/**
 * server/coach/deepseek.js — клиент к API DeepSeek.
 * Образец: transport.js (AbortSignal.timeout, redirect: 'error', никаких ключей и тел в ошибках/логах).
 * Предохранитель в памяти: при 402 вызовы встают на паузу на 1 час.
 */

import { ServiceError } from '../telegram/transport.js'

export function createDeepSeek({ apiKey, baseUrl = 'https://api.deepseek.com', fetcher = fetch, now = () => Date.now(), log = console.log, onCircuitOpen = null }) {
  let circuitOpenUntil = 0

  return {
    isCircuitOpen() {
      return now() < circuitOpenUntil
    },

    resetCircuit() {
      circuitOpenUntil = 0
    },

    async complete({ kind = 'line', model = 'deepseek-flash', system, user, messages = null, maxTokens = 200, temperature = 0.7, timeoutMs = 15_000, userId = 'anonymous', enableThinking = false, jsonMode = true }) {
      if (now() < circuitOpenUntil) {
        throw new ServiceError('coach-unavailable', 503)
      }

      if (!apiKey) {
        throw new ServiceError('coach-disabled', 503)
      }

      const start = now()
      let outcome = 'ok'
      let hitTokens = 0
      let missTokens = 0
      let outTokens = 0
      let usd = 0

      try {
        const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`
        const reqMessages = Array.isArray(messages) && messages.length > 0
          ? messages
          : [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ]
        const payload = {
          model,
          messages: reqMessages,
          ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
          max_tokens: maxTokens,
          temperature,
          thinking: { type: enableThinking ? 'enabled' : 'disabled' },
        }
        let response
        try {
          response = await fetcher(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeoutMs),
            redirect: 'error',
          })
        } catch (fetchErr) {
          outcome = 'network-error'
          throw new ServiceError('coach-unavailable', 503)
        }

        if (response.status === 402) {
          circuitOpenUntil = now() + 3600_000
          outcome = 'payment-required-circuit-opened'
          if (typeof onCircuitOpen === 'function') {
            Promise.resolve(onCircuitOpen()).catch(() => undefined)
          }
          throw new ServiceError('coach-unavailable', 503)
        }

        if (response.status === 429) {
          outcome = 'rate-limited'
          throw new ServiceError('coach-rate-limited', 429)
        }

        if (response.status === 400) {
          let errTag = 'blocked'
          try {
            const errJson = await response.json()
            const code = errJson?.error?.code || errJson?.error?.type
            if (typeof code === 'string' && code.length > 0 && code.length <= 48) {
              errTag = `blocked:${code}`
            }
          } catch {
            // ignore non-json error body
          }
          outcome = errTag
          throw new ServiceError('coach-blocked', 400)
        }

        if (response.status >= 500) {
          outcome = 'upstream-error'
          throw new ServiceError('coach-unavailable', 503)
        }

        if (!response.ok) {
          outcome = `http-${response.status}`
          throw new ServiceError('coach-unavailable', 503)
        }

        let data
        try {
          data = await response.json()
        } catch {
          outcome = 'bad-json-wrapper'
          throw new ServiceError('coach-bad-output', 502)
        }

        const choice = data?.choices?.[0]
        if (!choice) {
          outcome = 'empty-choices'
          throw new ServiceError('coach-bad-output', 502)
        }

        if (choice.message?.refusal) {
          outcome = 'refused'
          throw new ServiceError('coach-blocked', 400)
        }

        const content = choice.message?.content?.trim()
        if (!content) {
          outcome = 'empty-content'
          throw new ServiceError('coach-bad-output', 502)
        }

        let json
        try {
          json = JSON.parse(content)
        } catch {
          outcome = 'malformed-json-content'
          throw new ServiceError('coach-bad-output', 502)
        }

        const usage = data.usage || {}
        hitTokens = Number(usage.prompt_cache_hit_tokens) || 0
        missTokens = Number(usage.prompt_cache_miss_tokens ?? usage.prompt_tokens) || 0
        outTokens = Number(usage.completion_tokens) || 0

        const isPro = model.toLowerCase().includes('pro')
        const hitRate = isPro ? 0.00000014 : 0.00000007
        const missRate = isPro ? 0.00000055 : 0.00000028
        const outRate = isPro ? 0.00000219 : 0.00000042
        usd = (hitTokens * hitRate) + (missTokens * missRate) + (outTokens * outRate)

        return {
          json,
          usage: {
            hitTokens,
            missTokens,
            outTokens,
            usd,
          },
        }
      } catch (err) {
        if (!outcome || outcome === 'ok') {
          outcome = err.code || 'unknown-error'
        }
        throw err
      } finally {
        const durationMs = now() - start
        log(`[coach] ${kind}, ${model}, ${durationMs}ms, hit=${hitTokens}, miss=${missTokens}, out=${outTokens}, outcome=${outcome}`)
      }
    },

    async streamChat({ kind = 'chat', model = 'deepseek-v4-pro', messages, maxTokens = 1600, temperature = 0.52, timeoutMs = 35_000, userId = 'anonymous', enableThinking = false, onDelta }) {
      if (now() < circuitOpenUntil) {
        throw new ServiceError('coach-unavailable', 503)
      }
      if (!apiKey) {
        throw new ServiceError('coach-disabled', 503)
      }

      const start = now()
      let outcome = 'ok'
      let hitTokens = 0
      let missTokens = 0
      let outTokens = 0
      let usd = 0

      try {
        const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`
        let response
        try {
          response = await fetcher(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model,
              messages,
              stream: true,
              stream_options: { include_usage: true },
              max_tokens: maxTokens,
              temperature,
              thinking: { type: enableThinking ? 'enabled' : 'disabled' },
            }),
            signal: AbortSignal.timeout(timeoutMs),
            redirect: 'error',
          })
        } catch {
          outcome = 'network-error'
          throw new ServiceError('coach-unavailable', 503)
        }

        if (response.status === 402) {
          circuitOpenUntil = now() + 3600_000
          outcome = 'payment-required-circuit-opened'
          if (typeof onCircuitOpen === 'function') {
            Promise.resolve(onCircuitOpen()).catch(() => undefined)
          }
          throw new ServiceError('coach-unavailable', 503)
        }
        if (response.status === 429) {
          outcome = 'rate-limited'
          throw new ServiceError('coach-rate-limited', 429)
        }
        if (response.status === 400) {
          outcome = 'blocked'
          throw new ServiceError('coach-blocked', 400)
        }
        if (response.status >= 500 || !response.ok) {
          outcome = response.status >= 500 ? 'upstream-error' : `http-${response.status}`
          throw new ServiceError('coach-unavailable', 503)
        }

        let content = ''
        let usage = {}
        const ctype = response.headers?.get?.('content-type') ?? ''

        if (ctype.includes('text/event-stream') && response.body?.getReader) {
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ''
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() ?? ''
            for (const rawLine of lines) {
              const line = rawLine.trim()
              if (!line.startsWith('data:')) continue
              const payloadStr = line.slice(5).trim()
              if (!payloadStr || payloadStr === '[DONE]') continue
              try {
                const parsed = JSON.parse(payloadStr)
                if (parsed?.usage) usage = parsed.usage
                const delta = parsed?.choices?.[0]?.delta?.content
                if (typeof delta === 'string' && delta.length > 0) {
                  content += delta
                  if (typeof onDelta === 'function') onDelta(delta)
                }
              } catch {
                // Игнорируем неполные/служебные SSE-события
              }
            }
          }
        } else {
          let data
          try {
            data = await response.json()
          } catch {
            outcome = 'bad-json-wrapper'
            throw new ServiceError('coach-bad-output', 502)
          }
          const choice = data?.choices?.[0]
          if (!choice) {
            outcome = 'empty-choices'
            throw new ServiceError('coach-bad-output', 502)
          }
          if (choice.message?.refusal) {
            outcome = 'refused'
            throw new ServiceError('coach-blocked', 400)
          }
          content = typeof choice.message?.content === 'string' ? choice.message.content : ''
          usage = data.usage || {}
          if (content && typeof onDelta === 'function') onDelta(content)
        }

        if (!content.trim()) {
          outcome = 'empty-content'
          throw new ServiceError('coach-bad-output', 502)
        }

        hitTokens = Number(usage.prompt_cache_hit_tokens) || 0
        missTokens = Number(usage.prompt_cache_miss_tokens ?? usage.prompt_tokens) || 0
        outTokens = Number(usage.completion_tokens) || 0

        const isPro = model.toLowerCase().includes('pro')
        const hitRate = isPro ? 0.00000014 : 0.00000007
        const missRate = isPro ? 0.00000055 : 0.00000028
        const outRate = isPro ? 0.00000219 : 0.00000042
        usd = (hitTokens * hitRate) + (missTokens * missRate) + (outTokens * outRate)

        return {
          text: content.trim(),
          usage: { hitTokens, missTokens, outTokens, usd },
        }
      } catch (err) {
        if (!outcome || outcome === 'ok') {
          outcome = err.code || 'unknown-error'
        }
        throw err
      } finally {
        const durationMs = now() - start
        log(`[coach] ${kind}-stream, ${model}, ${durationMs}ms, hit=${hitTokens}, miss=${missTokens}, out=${outTokens}, outcome=${outcome}`)
      }
    },
  }
}
