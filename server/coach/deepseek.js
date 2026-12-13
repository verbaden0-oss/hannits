/**
 * server/coach/deepseek.js — клиент к API DeepSeek.
 * Образец: transport.js (AbortSignal.timeout, redirect: 'error', никаких ключей и тел в ошибках/логах).
 * Предохранитель в памяти: при 402 вызовы встают на паузу на 1 час.
 */

import { ServiceError } from '../telegram/transport.js'
import { EFFORT_BY_KIND } from './effort.js'
const ALLOWED_EFFORTS = new Set(["low", "high", "max"]);
const THINKING_MIN_MAX_TOKENS = 32768;
const SERVICE_MARKUP = "<｜";
const LIMIT_REACHED = JSON.stringify({ error: "limit-reached", hint: "Больше не ищи. Ответь человеку по тому, что уже найдено." });
const MAX_LIMIT_REMINDERS = 2;

function priceOf(model, { hitTokens, missTokens, outTokens }) {
  const isPro = model.toLowerCase().includes("pro");
  const hitRate = isPro ? 0.00000014 : 0.00000007;
  const missRate = isPro ? 0.00000055 : 0.00000028;
  const outRate = isPro ? 0.00000219 : 0.00000042;
  return hitTokens * hitRate + missTokens * missRate + outTokens * outRate;
}

function withUsage(err, model, tokens) {
  if (err instanceof ServiceError && tokens.hitTokens + tokens.missTokens + tokens.outTokens > 0) {
    err.usage = { ...tokens, usd: priceOf(model, tokens) };
  }
  return err;
}

function resolveEffort(effort, fallback) {
  return typeof effort === "string" && ALLOWED_EFFORTS.has(effort) ? effort : fallback;
}

function buildRequestBody({ model, messages, maxTokens, temperature, enableThinking, effort, jsonMode = false, stream = false, tools = null }) {
  const base = {
    model,
    messages,
    ...stream ? { stream: true, stream_options: { include_usage: true } } : {},
    ...jsonMode ? { response_format: { type: "json_object" } } : {},
    ...tools ? { tools } : {},
    max_tokens: enableThinking ? Math.max(maxTokens, THINKING_MIN_MAX_TOKENS) : maxTokens
  };
  if (enableThinking) {
    return {
      ...base,
      thinking: { type: "enabled" },
      reasoning_effort: effort
    };
  }
  return {
    ...base,
    temperature,
    thinking: { type: "disabled" }
  };
}

export function createDeepSeek({ apiKey, baseUrl = "https://api.deepseek.com", fetcher = fetch, now = () => Date.now(), log = console.log, onCircuitOpen = null, defaultReasoningEffort = "high" }) {
  let circuitOpenUntil = 0
  const defaultEffort = resolveEffort(defaultReasoningEffort, "high");

  return {
    isCircuitOpen() {
      return now() < circuitOpenUntil
    },

    resetCircuit() {
      circuitOpenUntil = 0
    },

    async complete({ kind = "line", model = "deepseek-flash", system, user, messages = null, maxTokens = 200, temperature = 0.7, timeoutMs = 45000, userId = "anonymous", enableThinking = true, reasoningEffort = EFFORT_BY_KIND[kind] ?? defaultEffort, jsonMode = true }) {
      if (now() < circuitOpenUntil) {
        throw new ServiceError('coach-unavailable', 503)
      }

      if (!apiKey) {
        throw new ServiceError('coach-disabled', 503)
      }
      const effort = resolveEffort(reasoningEffort, defaultEffort);

      const start = now()
      let outcome = 'ok'
      let hitTokens = 0
      let missTokens = 0
      let outTokens = 0

      try {
        const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`
        const reqMessages = Array.isArray(messages) && messages.length > 0
          ? messages
          : [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ]
        const payload = buildRequestBody({
          model,
          messages: reqMessages,
          maxTokens,
          temperature,
          enableThinking,
          effort,
          jsonMode,
          stream: false
        })
        const timeout = AbortSignal.timeout(timeoutMs);
        let response
        try {
          response = await fetcher(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(payload),
            signal: timeout,
            redirect: 'error',
          })
        } catch {
          outcome = timeout.aborted ? "timeout" : "network-error";
          throw new ServiceError("coach-unavailable", 503);
        }

        if (response.status === 402) {
          circuitOpenUntil = now() + 3600_000
          outcome = 'payment-required-circuit-opened'
          if (typeof onCircuitOpen === 'function') {
            Promise.resolve(onCircuitOpen()).catch(() => {
              return;
            })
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
          outcome = timeout.aborted ? "timeout" : "bad-json-wrapper"
          throw new ServiceError(timeout.aborted ? "coach-timeout" : "coach-bad-output", 502)
        }
        const usage = data?.usage || {};
        hitTokens = Number(usage.prompt_cache_hit_tokens) || 0;
        missTokens = Number(usage.prompt_cache_miss_tokens ?? usage.prompt_tokens) || 0;
        outTokens = Number(usage.completion_tokens) || 0;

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

        return {
          json,
          usage: {
            hitTokens,
            missTokens,
            outTokens,
            usd: priceOf(model, { hitTokens, missTokens, outTokens }),
          },
        }
      } catch (err) {
        if (!outcome || outcome === 'ok') {
          outcome = err.code || 'unknown-error'
        }
        throw withUsage(err, model, { hitTokens, missTokens, outTokens });
      } finally {
        const durationMs = now() - start
        log(`[coach] ${kind}, ${model}, ${durationMs}ms, hit=${hitTokens}, miss=${missTokens}, out=${outTokens}, outcome=${outcome}, thinking=${enableThinking ? effort : "off"}`)
      }
    },

    async streamChat({ kind = "chat", model = "deepseek-v4-pro", messages, maxTokens = 1600, temperature = 0.52, timeoutMs = 120000, userId = "anonymous", enableThinking = true, reasoningEffort = EFFORT_BY_KIND[kind] ?? defaultEffort, onDelta, onThinking = null, tools = null, runTool = null, maxToolRounds = 5, onStep = null, signal = null }) {
      if (now() < circuitOpenUntil) {
        throw new ServiceError('coach-unavailable', 503)
      }
      if (!apiKey) {
        throw new ServiceError('coach-disabled', 503)
      }
      const effort = resolveEffort(reasoningEffort, defaultEffort);

      const start = now()
      let outcome = 'ok'
      let hitTokens = 0
      let missTokens = 0
      let outTokens = 0
      const timeout = AbortSignal.timeout(timeoutMs);
      const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const breakReason = () => signal?.aborted ? "client-closed" : timeout.aborted ? "timeout" : "interrupted";
      const requestRound = async (roundMessages, roundTools, onFirstByte) => {
        const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
        const payload = buildRequestBody({
          model,
          messages: roundMessages,
          maxTokens,
          temperature,
          enableThinking,
          effort,
          jsonMode: false,
          stream: true,
          tools: roundTools
        });
        let response;
        try {
          response = await fetcher(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify(payload),
            signal: deadline,
            redirect: "error"
          });
        } catch {
          const reason = breakReason();
          outcome = reason === "interrupted" ? "network-error" : reason;
          throw new ServiceError(reason === "client-closed" ? "coach-cancelled" : "coach-unavailable", 503);
        }
        if (response.status === 402) {
          circuitOpenUntil = now() + 3600000;
          outcome = "payment-required-circuit-opened";
          if (typeof onCircuitOpen === "function") {
            Promise.resolve(onCircuitOpen()).catch(() => {
              return;
            });
          }
          throw new ServiceError("coach-unavailable", 503);
        }
        if (response.status === 429) {
          outcome = "rate-limited";
          throw new ServiceError("coach-rate-limited", 429);
        }
        if (response.status === 400) {
          outcome = "blocked";
          throw new ServiceError("coach-blocked", 400);
        }
        if (response.status >= 500 || !response.ok) {
          outcome = response.status >= 500 ? "upstream-error" : `http-${response.status}`;
          throw new ServiceError("coach-unavailable", 503);
        }
        let content = "";
        let emitted = 0;
        const emitSafe = (final) => {
          const markup = content.indexOf(SERVICE_MARKUP);
          const held = !final && content.endsWith(SERVICE_MARKUP[0]) ? content.length - 1 : content.length;
          const end = markup === -1 ? held : markup;
          if (end <= emitted)
            return;
          const text = content.slice(emitted, end);
          emitted = end;
          if (typeof onDelta === "function")
            onDelta(text);
        };
        let reasoning = "";
        let usage = {};
        const toolCalls = [];
        const ctype = response.headers?.get?.("content-type") ?? "";
        if (ctype.includes("text/event-stream") && response.body?.getReader) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder;
          let buffer = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done)
              break;
            onFirstByte();
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(`
`);
            buffer = lines.pop() ?? "";
            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith("data:"))
                continue;
              const payloadStr = line.slice(5).trim();
              if (!payloadStr || payloadStr === "[DONE]")
                continue;
              try {
                const parsed = JSON.parse(payloadStr);
                if (parsed?.usage)
                  usage = parsed.usage;
                const reasoningDelta = parsed?.choices?.[0]?.delta?.reasoning_content;
                if (typeof reasoningDelta === "string" && reasoningDelta.length > 0) {
                  reasoning += reasoningDelta;
                  if (typeof onThinking === "function")
                    onThinking();
                }
                for (const part of parsed?.choices?.[0]?.delta?.tool_calls ?? []) {
                  const call = toolCalls[part.index ?? 0] ??= { id: "", type: "function", function: { name: "", arguments: "" } };
                  if (part.id)
                    call.id = part.id;
                  if (part.function?.name)
                    call.function.name = part.function.name;
                  call.function.arguments += part.function?.arguments ?? "";
                }
                const delta = parsed?.choices?.[0]?.delta?.content;
                if (typeof delta === "string" && delta.length > 0) {
                  content += delta;
                  emitSafe(false);
                }
              } catch {}
            }
          }
        } else {
          let data;
          try {
            data = await response.json();
          } catch {
            outcome = "bad-json-wrapper";
            throw new ServiceError("coach-bad-output", 502);
          }
          const choice = data?.choices?.[0];
          if (!choice) {
            outcome = "empty-choices";
            throw new ServiceError("coach-bad-output", 502);
          }
          if (choice.message?.refusal) {
            outcome = "refused";
            throw new ServiceError("coach-blocked", 400);
          }
          content = typeof choice.message?.content === "string" ? choice.message.content : "";
          usage = data.usage || {};
        }
        emitSafe(true);
        hitTokens += Number(usage.prompt_cache_hit_tokens) || 0;
        missTokens += Number(usage.prompt_cache_miss_tokens ?? usage.prompt_tokens) || 0;
        outTokens += Number(usage.completion_tokens) || 0;
        return { content, reasoning, toolCalls: toolCalls.filter((call) => call?.id && call.function.name) };
      };
      const streamRound = async (roundMessages, roundTools) => {
        const from = now();
        let firstByteAt = null;
        try {
          return await requestRound(roundMessages, roundTools, () => {
            firstByteAt ??= now();
          });
        } catch (err) {
          if (err instanceof ServiceError)
            throw err;
          outcome = breakReason();
          throw new ServiceError({ "client-closed": "coach-cancelled", timeout: "coach-timeout", interrupted: "coach-interrupted" }[outcome], 502);
        } finally {
          onStep?.({ type: "model", ms: now() - from, waitMs: (firstByteAt ?? now()) - from });
        }
      };
      const timedTool = async (name, rawArguments) => {
        const from = now();
        let failed = true;
        try {
          const output = await runTool(name, rawArguments);
          failed = /^\{"(?:ok":false|error")/.test(output);
          return output;
        } finally {
          onStep?.({ type: "tool", name, ms: now() - from, failed });
        }
      };

      try {
        let activeTools = Array.isArray(tools) && tools.length > 0 && typeof runTool === "function" ? tools : null;
        let conversation = messages;

        let content = ''
        for (let roundIndex = 0;; roundIndex++) {
          let result;
          try {
            result = await streamRound(conversation, activeTools);
          } catch (err) {
            if (!activeTools || err.code !== "coach-blocked")
              throw err;
            activeTools = null;
            conversation = messages;
            outcome = "ok";
            result = await streamRound(conversation, null);
          }
          content = result.content;
          if (!activeTools || result.toolCalls.length === 0)
            break;
          if (roundIndex >= maxToolRounds + MAX_LIMIT_REMINDERS) {
            content = "";
            break;
          }
          onThinking?.();
          const toolsFrom = now();
          const outputs = await Promise.all(result.toolCalls.map((call) => roundIndex < maxToolRounds ? timedTool(call.function.name, call.function.arguments) : LIMIT_REACHED));
          onStep?.({ type: "tools", ms: now() - toolsFrom });
          if (signal?.aborted) {
            outcome = "client-closed";
            throw new ServiceError("coach-cancelled", 502);
          }
          conversation = [
            ...conversation,
            { role: "assistant", content: result.content, reasoning_content: result.reasoning, tool_calls: result.toolCalls },
            ...result.toolCalls.map((call, i) => ({ role: "tool", tool_call_id: call.id, content: outputs[i] }))
          ];
        }

        if (content.includes(SERVICE_MARKUP)) {
          outcome = "service-markup";
          throw new ServiceError("coach-bad-output", 502);
        }

        if (!content.trim()) {
          outcome = 'empty-content'
          throw new ServiceError('coach-bad-output', 502)
        }

        return {
          text: content.trim(),
          usage: { hitTokens, missTokens, outTokens, usd: priceOf(model, { hitTokens, missTokens, outTokens }) },
        }
      } catch (err) {
        if (!outcome || outcome === 'ok') {
          outcome = err.code || 'unknown-error'
        }
        throw withUsage(err, model, { hitTokens, missTokens, outTokens });
      } finally {
        const durationMs = now() - start
        log(`[coach] ${kind}-stream, ${model}, ${durationMs}ms, hit=${hitTokens}, miss=${missTokens}, out=${outTokens}, outcome=${outcome}, thinking=${enableThinking ? effort : "off"}`)
      }
    },
  }
}
