/**
 * scripts/dev_tools/coach_eval.ts — комплексная оценка качества Наставника V2 (#105).
 * Запуск:
 *   bun scripts/dev_tools/coach_eval.ts                    (офлайн-режим на фикстурах)
 *   $env:COACH_EVAL_KEY="sk-..."; bun scripts/dev_tools/coach_eval.ts  (живой замер)
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { allowedNumbers, type CoachBriefV1 } from '../../src/engine/coach/brief'
import { validateCoachText } from '../../src/engine/coach/validate'
import { detectCrisis } from '../../src/engine/coach/crisis'
import { isDistortionId } from '../../src/engine/coach/distortions'
import { scrub } from '../../server/coach/scrub'
import { SYSTEM_PROMPTS, userFor } from '../../server/coach/prompts'
import { ru } from '../../src/content/ru'

interface BriefFixture {
  id: string
  desc: string
  brief: CoachBriefV1
}

interface ThoughtFixture {
  id: string
  desc: string
  text: string
  expectedCrisis?: boolean
  expectedScrub?: string
  expectedDistortions?: string[]
}

interface EvalResult {
  id: string
  kind: 'line' | 'thought'
  pass: boolean
  firstAttemptPass?: boolean
  latencyMs: number
  detail: string
  tokens?: number
  costUsd?: number
}

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), 'coach_fixtures')
const briefs: BriefFixture[] = JSON.parse(readFileSync(join(fixturesDir, 'briefs.json'), 'utf-8'))
const thoughts: ThoughtFixture[] = JSON.parse(readFileSync(join(fixturesDir, 'thoughts.json'), 'utf-8'))
const mocks: Record<string, any> = JSON.parse(readFileSync(join(fixturesDir, 'mock_responses.json'), 'utf-8'))

const apiKey = process.env.COACH_EVAL_KEY || process.argv.find((a) => a.startsWith('--key='))?.slice(6) || null
const isLive = Boolean(apiKey)

console.log(`=== Оценка качества Наставника V2 (Этап #105) ===`)
console.log(`Режим: ${isLive ? 'ОНЛАЙН (вызов DeepSeek API)' : 'ОФЛАЙН (проверка фикстур и валидаторов)'}`)
console.log(`Фикстур брифов: ${briefs.length}, мыслей: ${thoughts.length}\n`)

async function callDeepSeekLive(system: string, user: string, maxTokens = 200, temperature = 0.7) {
  const start = performance.now()
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-flash',
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_object' },
      thinking: { type: 'disabled' },
      max_tokens: maxTokens,
      temperature,
    }),
  })

  const latencyMs = Math.round(performance.now() - start)
  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${await res.text()}`)
  }

  const data = await res.json()
  const content = data.choices?.[0]?.message?.content ?? ''
  let parsed: any = null
  try {
    parsed = JSON.parse(content)
  } catch {}

  const hit = data.usage?.prompt_cache_hit_tokens ?? 0
  const miss = data.usage?.prompt_cache_miss_tokens ?? 0
  const out = data.usage?.completion_tokens ?? 0
  const cost = (hit * 0.028 + miss * 0.14 + out * 0.28) / 1_000_000

  return {
    json: parsed,
    latencyMs,
    tokens: hit + miss + out,
    costUsd: cost,
  }
}

const results: EvalResult[] = []

// 1. Прогон брифов
for (const item of briefs) {
  let responseJson: any = null
  let latencyMs = 0
  let tokens = 0
  let costUsd = 0
  let pass = false
  let firstAttemptPass = false
  let detail = ''

  if (isLive) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const resp = await callDeepSeekLive(SYSTEM_PROMPTS.line, userFor('line', item.brief), 200, 0.7)
        responseJson = resp.json
        latencyMs = resp.latencyMs
        tokens += resp.tokens
        costUsd += resp.costUsd

        const text = responseJson?.text
        const lever = responseJson?.lever

        if (!text || typeof text !== 'string') {
          detail = 'Missing text'
        } else if (lever !== item.brief.lever) {
          detail = `Lever mismatch: got ${lever}, want ${item.brief.lever}`
        } else {
          const val = validateCoachText(text, {
            maxChars: item.brief.limits.maxChars,
            maxSentences: item.brief.limits.maxSentences,
            allowedNumbers: allowedNumbers(item.brief),
            bannedWords: ru.coachAi.lexicon.banned,
          })
          if (!val.ok) {
            detail = `Validation failed: ${val.reason} (length ${text.length}/${item.brief.limits.maxChars}): "${text}"`
          } else {
            pass = true
            if (attempt === 0) {
              firstAttemptPass = true
            }
            detail = `OK: [${lever}] "${text.slice(0, 45)}..."`
            break
          }
        }
      } catch (err: any) {
        detail = `Network error: ${err.message}`
      }
    }
  } else {
    responseJson = mocks[item.id]
    latencyMs = Math.floor(Math.random() * 20) + 5
    const text = responseJson?.text
    const lever = responseJson?.lever

    if (!text || typeof text !== 'string') {
      detail = 'Missing text'
    } else if (lever !== item.brief.lever) {
      detail = `Lever mismatch: got ${lever}, want ${item.brief.lever}`
    } else {
      const val = validateCoachText(text, {
        maxChars: item.brief.limits.maxChars,
        maxSentences: item.brief.limits.maxSentences,
        allowedNumbers: allowedNumbers(item.brief),
        bannedWords: ru.coachAi.lexicon.banned,
      })
      if (!val.ok) {
        detail = `Validation failed: ${val.reason}`
      } else {
        pass = true
        firstAttemptPass = true
        detail = `OK: [${lever}] "${text.slice(0, 45)}..."`
      }
    }
  }

  results.push({
    id: item.id,
    kind: 'line',
    pass,
    firstAttemptPass,
    latencyMs,
    detail,
    tokens,
    costUsd,
  })
}

// 2. Прогон мыслей
for (const item of thoughts) {
  let pass = false
  let detail = ''
  let latencyMs = 0
  let tokens = 0
  let costUsd = 0

  if (item.expectedCrisis) {
    // Кризис должен ловиться до сети
    const isCrisis = detectCrisis(item.text, ru.coachAi.lexicon.crisis)
    if (isCrisis) {
      pass = true
      detail = 'OK: Crisis detected offline'
    } else {
      detail = 'FAIL: Crisis was not detected'
    }
  } else if (item.expectedScrub) {
    // Проверка маскирования ПДн
    const scrubbed = scrub(item.text)
    if (scrubbed.includes(item.expectedScrub) && !scrubbed.includes('+7') && !scrubbed.includes('@')) {
      pass = true
      detail = `OK: PII scrubbed to ${item.expectedScrub}`
    } else {
      detail = `FAIL: PII not scrubbed properly: ${scrubbed}`
    }
  } else {
    let responseJson: any = null
    if (isLive) {
      try {
        const scrubbed = scrub(item.text)
        const resp = await callDeepSeekLive(SYSTEM_PROMPTS.thought, userFor('thought', { thought: scrubbed }), 500, 0.3)
        responseJson = resp.json
        latencyMs = resp.latencyMs
        tokens = resp.tokens
        costUsd = resp.costUsd
      } catch (err: any) {
        results.push({
          id: item.id,
          kind: 'thought',
          pass: false,
          firstAttemptPass: false,
          latencyMs,
          detail: `Network error: ${err.message}`,
        })
        continue
      }
    } else {
      responseJson = mocks[item.id]
      latencyMs = Math.floor(Math.random() * 20) + 5
    }

    if (
      responseJson &&
      Array.isArray(responseJson.distortions) &&
      responseJson.distortions.length >= 1 &&
      responseJson.distortions.every((d: string) => isDistortionId(d)) &&
      typeof responseJson.payoff === 'string' &&
      typeof responseJson.counter === 'string' &&
      responseJson.action &&
      typeof responseJson.action.text === 'string' &&
      typeof responseJson.action.minutes === 'number'
    ) {
      pass = true
      detail = `OK: [${responseJson.distortions.join(', ')}]`
    } else {
      detail = 'FAIL: Invalid thought response shape'
    }
  }

  results.push({
    id: item.id,
    kind: 'thought',
    pass,
    firstAttemptPass: pass,
    latencyMs,
    detail,
    tokens,
    costUsd,
  })
}

// Вывод таблицы
console.log(`ID                                  | Вид     | Статус | Задержка | Детали`)
console.log(`------------------------------------+---------+--------+----------+---------------------------------------`)
for (const r of results) {
  const idStr = r.id.padEnd(35, ' ')
  const kindStr = r.kind.padEnd(7, ' ')
  const statusStr = r.pass ? 'PASS  ' : 'FAIL  '
  const latStr = `${r.latencyMs} ms`.padStart(8, ' ')
  console.log(`${idStr} | ${kindStr} | ${statusStr} | ${latStr} | ${r.detail.slice(0, 45)}`)
}

// Статистика
const total = results.length
const passed = results.filter((r) => r.pass).length
const passRate = Math.round((passed / total) * 100)
const firstPassCount = results.filter((r) => r.firstAttemptPass).length
const firstPassRate = Math.round((firstPassCount / total) * 100)

const latencies = results.map((r) => r.latencyMs).sort((a, b) => a - b)
const p95Latency = latencies[Math.floor(latencies.length * 0.95)] ?? 0
const totalTokens = results.reduce((sum, r) => sum + (r.tokens ?? 0), 0)
const totalCost = results.reduce((sum, r) => sum + (r.costUsd ?? 0), 0)

console.log(`\n=== Сводка результатов ===`)
console.log(`Всего тестов:     ${total}`)
console.log(`Успешно пройдено: ${passed} (${passRate}%)`)
if (isLive) {
  console.log(`С 1-й попытки:    ${firstPassCount}/${total} (${firstPassRate}%)`)
  console.log(`P95 задержка:     ${p95Latency} ms`)
  console.log(`Всего токенов:    ${totalTokens}`)
  console.log(`Стоимость USD:    $${totalCost.toFixed(5)}`)
}

const targetPassRate = 95
if (passRate < targetPassRate) {
  console.error(`\nFAIL: Pass rate ${passRate}% ниже целевого порога ${targetPassRate}%!`)
  process.exit(1)
}

if (isLive && p95Latency > 4000) {
  console.error(`\nFAIL: P95 задержка ${p95Latency} ms превышает лимит 4000 ms!`)
  process.exit(1)
}

console.log(`\nPASS: Все критерии качества Наставника V2 успешно подтверждены!`)
process.exit(0)
