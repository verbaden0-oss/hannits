import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const projectRoot = resolve(import.meta.dirname, '../..')
const artifactDir = mkdtempSync(join(tmpdir(), 'stride-ui-layout-'))
const serverLogPath = join(artifactDir, 'vite.log')
const reportPath = join(artifactDir, 'report.json')
const longGoalTitle =
  'Запустить образовательную мастерскую для русскоязычных подростков и наставников к осени следующего года'
const longTaskTitle =
  'Подготовить подробную программу первого открытого занятия для участников образовательной мастерской'
const longHabitTitle =
  'Пройтись после обеда без телефона и спокойно вернуться к делам'

const textScaleCss = `
  :root {
    --stride-text-large-title: 51px;
    --stride-text-large-title-line: 61px;
    --stride-text-title: 33px;
    --stride-text-title-line: 42px;
    --stride-text-body: 25.5px;
    --stride-text-body-line: 33px;
    --stride-text-caption: 19.5px;
    --stride-text-caption-line: 27px;
    --stride-text-tab-label: 16.5px;
    --stride-text-tab-label-line: 20px;
  }
`

function findChromium() {
  const pwRoot = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : null
  const pwBins = []
  if (pwRoot && existsSync(pwRoot)) {
    for (const dir of readdirSync(pwRoot)) {
      if (dir.startsWith('chromium-')) {
        pwBins.push(join(pwRoot, dir, 'chrome-win64', 'chrome.exe'))
      }
    }
  }
  const candidates = [
    process.env.CHROMIUM_PATH,
    ...pwBins,
    '/repl/tools/bin/chromium',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean)
  const executable = candidates.find((candidate) => existsSync(candidate))
  assert(executable, 'Chromium not found. Set CHROMIUM_PATH to a Chromium executable.')
  return executable
}

async function freePort() {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await new Promise((resolveListen, reject) => {
    server.once('listening', resolveListen)
    server.once('error', reject)
  })
  const address = server.address()
  assert(address && typeof address === 'object', 'Could not reserve a local port.')
  const { port } = address
  await new Promise((resolveClose, reject) => {
    server.close((error) => (error ? reject(error) : resolveClose()))
  })
  return port
}

async function waitForServer(baseUrl, server, serverOutput) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Vite exited before becoming ready.\n${serverOutput()}`)
    }
    try {
      const response = await fetch(baseUrl, { signal: AbortSignal.timeout(1500) })
      if (response.ok) return
    } catch {
      // The server is still starting.
    }
    await delay(250)
  }
  throw new Error(`Vite did not become ready within 30 seconds.\n${serverOutput()}`)
}

async function seedSyntheticData(page) {
  await page.evaluate(async ({ goalTitle, taskTitle, longHabitTitle }) => {
    const { db } = await import('/src/db/schema.ts')
    await db.open()
    const now = new Date()
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-')
    const shiftDate = (date, offset) => {
      const value = new Date(`${date}T12:00:00`)
      value.setDate(value.getDate() + offset)
      return [
        value.getFullYear(),
        String(value.getMonth() + 1).padStart(2, '0'),
        String(value.getDate()).padStart(2, '0'),
      ].join('-')
    }
    const habitId = 'ui-regression-habit'
    const habitStart = shiftDate(today, -2)

    const recoveryPlan = {
      id: 'me',
      enabled: true,
      startedAt: shiftDate(today, -46),
      relapses: [],
      dailySpend: 350,
      currency: '₴',
      values: ['Спокойствие', 'Семья'],
      warningSigns: ['Мысли об отыгрыше'],
      triggers: ['Вечер пятницы'],
      barriers: ['Лимит на переводы'],
    }
    const recoveryReview = {
      id: 'ui-regression-review',
      date: shiftDate(today, -3),
      whatHappened: 'После сложного дня захотелось отвлечься.',
      triggers: ['Усталость'],
      thoughts: ['Нужно быстро забыться'],
      feelings: ['Тревога'],
      whatHelped: ['Прогулка'],
      nextTime: 'Позвонить близкому',
      createdAt: today,
    }
    const thoughtRecord = {
      id: 'ui-regression-thought',
      date: shiftDate(today, -2),
      situation: 'Тяжёлый день',
      automaticThought: 'Не справлюсь',
      emotions: 'Тревога',
      evidenceFor: 'Усталость',
      evidenceAgainst: 'Уже справлялся раньше',
      balancedThought: 'Можно сделать один небольшой шаг',
      action: 'Выйти на прогулку',
      createdAt: today,
    }
    await db.transaction(
      'rw',
      db.profile,
      db.goals,
      db.tasks,
      db.habits,
      db.checkins,
      db.recoveryPlan,
      db.lapseReviews,
      db.thoughtRecords,
      async () => {
      await db.profile.put({
        id: 'me',
        name: '',
        identity: null,
        achievements: {},
        levelsUpped: 0,
        settings: { reminderTime: null },
        onboarded: true,
        createdAt: today,
      })
      await db.goals.put({
        id: 'ui-regression-goal',
        title: goalTitle,
        why: 'Помочь начинающим специалистам найти безопасное место для обучения, практики и взаимной поддержки.',
        targetDate: null,
        status: 'active',
        milestones: [
          {
            id: 'ui-regression-milestone',
            title: 'Собрать подробную программу занятий и пригласить первых участников',
            done: true,
          },
        ],
        habitId: null,
        skillId: null,
        createdAt: today,
      })
      await db.tasks.put({
        id: 'ui-regression-task',
        title: taskTitle,
        note: 'Изолированная запись автоматической проверки компоновки.',
        date: today,
        time: null,
        durationMin: 45,
        priority: 2,
        status: 'open',
        completedAt: null,
        goalId: 'ui-regression-goal',
        habitId: null,
        skillId: null,
        practiceKey: null,
        repeat: 'none',
        seriesId: null,
        remind: false,
        sortOrder: 0,
        createdAt: today,
      })
      await db.habits.put({
        id: habitId,
        catalogId: null,
        title: 'Короткая прогулка',
        mini: 'Выйти на две минуты',
        full: 'Пройтись десять минут',
        anchor: null,
        days: [1, 2, 3, 4, 5, 6, 7],
        time: null,
        color: 'blue',
        icon: 'footprints',
        level: 0,
        progression: ['Выйти на две минуты', 'Пройтись десять минут'],
        identity: null,
        place: null,
        fallback: null,
        allowance: null,
        contractSigned: null,
        createdAt: habitStart,
        levelChangedAt: null,
        archived: false,
      })
      await db.habits.put({
        id: 'ui-regression-long-habit',
        catalogId: null,
        title: longHabitTitle,
        mini: 'Выйти на две минуты',
        full: 'Пройтись десять минут без телефона',
        anchor: 'После обеда',
        days: [1, 2, 3, 4, 5, 6, 7],
        time: null,
        color: 'green',
        icon: 'footprints',
        level: 0,
        progression: ['Выйти на две минуты', 'Пройтись десять минут без телефона'],
        identity: null,
        place: null,
        fallback: null,
        allowance: null,
        contractSigned: null,
        createdAt: habitStart,
        levelChangedAt: null,
        archived: false,
      })
      await db.checkins.bulkPut([-2, -1, 0].map((offset) => {
        const date = shiftDate(today, offset)
        return { id: `${habitId}:${date}`, habitId, date, status: 'done' }
      }))
      await db.recoveryPlan.put(recoveryPlan)
      await db.lapseReviews.put(recoveryReview)
      await db.thoughtRecords.put(thoughtRecord)
      },
    )

    const urgeEntry = {
      date: shiftDate(today, -1),
      at: new Date().toISOString(),
      hour: 20,
      urge: 'Мысли об отыгрыше',
      intensity: 6,
      emotion: 'Тревога',
    }
    localStorage.setItem('stride:urges', JSON.stringify([urgeEntry]))
    const { useRecoveryStore } = await import('/src/state/recovery.ts')
    useRecoveryStore.setState({
      loaded: true,
      plan: recoveryPlan,
      reviews: [recoveryReview],
      thoughts: [thoughtRecord],
      urges: [urgeEntry],
    })
  }, { goalTitle: longGoalTitle, taskTitle: longTaskTitle, longHabitTitle })
}

async function auditLayout(page, scopeSelector, label) {
  const result = await page.evaluate((selector) => {
    const scope = document.querySelector(selector)
    if (!scope) return { error: `Missing layout scope: ${selector}` }

    const errors = []
    const textFragments = []
    const width = document.documentElement.clientWidth
    const height = document.documentElement.clientHeight
    const minimumOverlap = 2
    const scopeRect = scope.getBoundingClientRect()
    const intersects = (a, b) =>
      a.right > b.left + 0.5 && a.left < b.right - 0.5 &&
      a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5
    const isVisible = (element) => {
      if (element.closest('[aria-hidden="true"]')) return false
      for (let current = element; current && current !== scope.parentElement; current = current.parentElement) {
        const style = getComputedStyle(current)
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false
        if (current === scope) break
      }
      return true
    }

    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      const text = node.textContent?.replace(/\s+/g, ' ').trim()
      const parent = node.parentElement
      if (!text || !parent || !isVisible(parent)) continue

      const range = document.createRange()
      range.selectNodeContents(node)
      const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
      if (rects.length === 0) continue
      const fontSize = Number.parseFloat(getComputedStyle(parent).fontSize) || 16

      for (const rect of rects) {
        const description = text.length > 90 ? `${text.slice(0, 87)}…` : text
        // Range boxes include font leading around glyphs. Inset them slightly to
        // compare visible text rather than treating adjacent line boxes as collisions.
        const glyphInset = fontSize * 0.12
        let visibleRect = {
          left: rect.left,
          top: rect.top + glyphInset,
          right: rect.right,
          bottom: rect.bottom - glyphInset,
        }
        let ellipsisRect = null
        let scrollClippedHorizontally = false
        let scrollClippedVertically = false
        const hiddenClips = []
        for (let ancestor = parent; ancestor && ancestor !== scope.parentElement; ancestor = ancestor.parentElement) {
          const style = getComputedStyle(ancestor)
          if (style.textOverflow === 'ellipsis' || style.webkitLineClamp !== 'none') {
            ellipsisRect = ancestor.getBoundingClientRect()
          }
          const ancestorRect = ancestor.getBoundingClientRect()
          if (['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowX)) {
            visibleRect.left = Math.max(visibleRect.left, ancestorRect.left)
            visibleRect.right = Math.min(visibleRect.right, ancestorRect.right)
            if (rect.left < ancestorRect.left - 1 || rect.right > ancestorRect.right + 1) {
              if (['auto', 'scroll'].includes(style.overflowX)) scrollClippedHorizontally = true
              else if (!scrollClippedHorizontally) {
                hiddenClips.push(`Text is clipped horizontally by ${ancestor.tagName.toLowerCase()}: "${description}"`)
              }
            }
          }
          if (['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowY)) {
            visibleRect.top = Math.max(visibleRect.top, ancestorRect.top)
            visibleRect.bottom = Math.min(visibleRect.bottom, ancestorRect.bottom)
            if (rect.top < ancestorRect.top - 1 || rect.bottom > ancestorRect.bottom + 1) {
              if (!['auto', 'scroll'].includes(style.overflowY)) {
                if (!scrollClippedVertically) {
                  hiddenClips.push(`Text is clipped vertically by ${ancestor.tagName.toLowerCase()}: "${description}"`)
                }
              } else {
                scrollClippedVertically = true
              }
            }
          }
          if (ancestor === scope) break
        }
        if (ellipsisRect) {
          visibleRect.left = Math.max(visibleRect.left, ellipsisRect.left)
          visibleRect.top = Math.max(visibleRect.top, ellipsisRect.top)
          visibleRect.right = Math.min(visibleRect.right, ellipsisRect.right)
          visibleRect.bottom = Math.min(visibleRect.bottom, ellipsisRect.bottom)
        }
        if (!ellipsisRect) errors.push(...hiddenClips)
        if (visibleRect.right <= visibleRect.left || visibleRect.bottom <= visibleRect.top) continue
        if (!intersects(visibleRect, scopeRect) ||
            !intersects(visibleRect, { left: 0, top: 0, right: width, bottom: height })) continue
        const container = parent.closest('.surface, .agenda-task-row, [role="dialog"]')
        const containerRect = container?.getBoundingClientRect()
        if (!ellipsisRect && !scrollClippedHorizontally && (rect.left < -1 || rect.right > width + 1)) {
          errors.push(`Text leaves viewport horizontally: "${description}" (${rect.left.toFixed(1)}..${rect.right.toFixed(1)} / ${width})`)
        }
        if (!ellipsisRect && containerRect &&
            (!scrollClippedHorizontally && (rect.left < containerRect.left - 1 || rect.right > containerRect.right + 1))) {
          errors.push(`Text leaves its container: "${description}"`)
        }

        textFragments.push({ node, text: description, rect: visibleRect })
      }
    }

    for (let left = 0; left < textFragments.length; left += 1) {
      for (let right = left + 1; right < textFragments.length; right += 1) {
        const a = textFragments[left].rect
        const b = textFragments[right].rect
        const overlapWidth = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const overlapHeight = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (textFragments[left].node !== textFragments[right].node &&
            overlapWidth > minimumOverlap && overlapHeight > minimumOverlap) {
          errors.push(
            `Text overlaps by ${overlapWidth.toFixed(1)}×${overlapHeight.toFixed(1)} px: ` +
            `"${textFragments[left].text}" at ${a.left.toFixed(1)},${a.top.toFixed(1)}..${a.right.toFixed(1)},${a.bottom.toFixed(1)} and ` +
            `"${textFragments[right].text}" at ${b.left.toFixed(1)},${b.top.toFixed(1)}..${b.right.toFixed(1)},${b.bottom.toFixed(1)}`,
          )
        }
      }
    }

    const controls = [...scope.querySelectorAll('button, input, textarea, select')]
      .filter((control) => {
        if (!isVisible(control)) return false
        let rect = control.getBoundingClientRect()
        if (!intersects(rect, scopeRect)) return false
        for (let ancestor = control.parentElement; ancestor && ancestor !== scope.parentElement; ancestor = ancestor.parentElement) {
          const style = getComputedStyle(ancestor)
          const ancestorRect = ancestor.getBoundingClientRect()
          if (['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowX)) {
            rect = { ...rect, left: Math.max(rect.left, ancestorRect.left), right: Math.min(rect.right, ancestorRect.right) }
          }
          if (['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowY)) {
            rect = { ...rect, top: Math.max(rect.top, ancestorRect.top), bottom: Math.min(rect.bottom, ancestorRect.bottom) }
          }
          if (rect.right <= rect.left || rect.bottom <= rect.top) return false
          if (ancestor === scope) break
        }
        return intersects(rect, { left: 0, top: 0, right: width, bottom: height })
      })
    for (const control of controls) {
      const rect = control.getBoundingClientRect()
      const label = (control.getAttribute('aria-label') || control.textContent || control.tagName)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80)
      if (rect.left < -1 || rect.right > width + 1) {
        errors.push(`Control leaves viewport horizontally: "${label}" (${rect.left.toFixed(1)}..${rect.right.toFixed(1)} / ${width})`)
      }
      if (scope.matches('[role="dialog"]') &&
          (rect.left < scopeRect.left - 1 || rect.right > scopeRect.right + 1 || rect.bottom > scopeRect.bottom + 1)) {
        errors.push(`Control is clipped by the goal sheet: "${label}"`)
      }
    }

    return { errors, checkedTextFragments: textFragments.length, checkedControls: controls.length }
  }, scopeSelector)

  if (result.error) throw new Error(`${label}: ${result.error}`)
  assert.deepEqual(result.errors, [], `${label} layout audit failed:\n${result.errors.join('\n')}`)
  return { label, ...result }
}

async function openGoalSheet(page) {
  const menu = page.locator('button[aria-haspopup="menu"]').first()
  await menu.click()
  await page.getByRole('menuitem', { name: 'Этапы и правка' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ state: 'visible' })
  await page.waitForTimeout(200)
  return dialog
}

async function verifyDetector(page, report) {
  await page.evaluate(() => {
    const scope = document.querySelector('.overflow-y-auto')
    if (!scope) throw new Error('Layout detector self-test requires a screen scroller.')

    const first = document.createElement('span')
    first.textContent = 'overlap probe one'
    Object.assign(first.style, {
      position: 'fixed',
      left: '24px',
      top: '140px',
      zIndex: '99999',
      font: '24px/30px sans-serif',
      pointerEvents: 'none',
    })
    const second = first.cloneNode()
    second.textContent = 'overlap probe two'
    scope.append(first, second)

    const escaped = document.createElement('span')
    escaped.className = 'surface'
    escaped.textContent = 'container overflow probe'
    Object.assign(escaped.style, {
      position: 'fixed',
      left: '24px',
      top: '220px',
      width: '40px',
      height: '30px',
      overflow: 'visible',
      whiteSpace: 'nowrap',
      font: '16px/20px sans-serif',
      pointerEvents: 'none',
    })
    scope.append(escaped)
  })

  try {
    await auditLayout(page, '.overflow-y-auto', 'layout detector self-test')
    throw new Error('Layout detector did not report injected overlap and container overflow.')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    assert.match(message, /Text overlaps/, 'The detector must fail on intersecting text.')
    assert.match(message, /Text leaves its container/, 'The detector must fail on text outside its container.')
    report.detectorSelfTest = 'overlap and container escape detected'
  } finally {
    await page.evaluate(() => {
      document.querySelectorAll('.overflow-y-auto [style*="overlap probe"], .overflow-y-auto [style*="container overflow probe"]').forEach((node) => node.remove())
      const scope = document.querySelector('.overflow-y-auto')
      if (scope) {
        for (const node of [...scope.querySelectorAll('span')]) {
          if (node.textContent?.includes('overlap probe') || node.textContent?.includes('container overflow probe')) node.remove()
        }
      }
    })
  }
}

/** Весь /api закрыт заглушкой на всё время проверки: поддельный вход не должен дойти до настоящего сервера. */
async function stubAccount(context) {
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  const account = { token: 'ui-regression-token', record: { id: 'ui-regression-user', email: 'ui@example.test' } }
  await context.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth-with-password')) {
      return route.request().postDataJSON()?.password === 'ui-password' ? json(route, account) : json(route, { data: {} }, 400)
    }
    if (path.endsWith('/auth-refresh')) return json(route, account)
    if (path.endsWith('/api/batch')) return json(route, (route.request().postDataJSON()?.requests ?? []).map(() => ({ status: 200 })))
    if (path.includes('/api/collections/')) return json(route, { items: [] })
    return route.fulfill({ status: 204, body: '' })
  })
}

/** Без входа приложение закрыто; после входа открывается сразу, без второго экрана входа. */
async function verifyAuthGate(page, baseUrl, report) {
  await page.goto(`${baseUrl}/today`, { waitUntil: 'domcontentloaded' })
  await page.locator('.splash').waitFor({ state: 'detached' })
  await page.getByRole('heading', { name: 'Вход в OpenEyes' }).waitFor({ state: 'visible' })
  assert.equal(await page.locator('nav').count(), 0, 'Tabs must stay hidden until sign-in.')
  report.scenarios.push(await auditLayout(page, '[role="main"]', 'sign-in gate'))
  const submit = page.getByRole('button', { name: 'Войти', exact: true })
  await page.getByLabel('Email').fill('ui@example.test')
  await page.getByLabel('Пароль').fill('wrong')
  await submit.click()
  await page.getByRole('alert').waitFor({ state: 'visible' })
  await page.getByLabel('Пароль').fill('ui-password')
  await submit.click()
  await page.waitForURL(/\/today(?:$|[?#])/, { timeout: 10_000 })
  await page.locator('nav').first().waitFor({ state: 'visible', timeout: 10_000 })
  console.log('Passed sign-in gate and first load')
}

async function waitForScreen(page, baseUrl, route) {
  await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded' })
  await page.locator('.overflow-y-auto').first().waitFor({ state: 'visible' })
  await page.locator('.splash').waitFor({ state: 'detached' })
}

async function holdTile(page, tile) {
  // По центру экрана: у нижнего края плитку закрывает панель вкладок.
  await tile.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const bounds = await tile.boundingBox()
  assert(bounds, 'The tile should be visible before long-pressing it.')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(650)
  await page.mouse.up()
}

async function verifyLongPressPreviews(page, baseUrl, report) {
  await page.emulateMedia({ colorScheme: 'light' })

  await waitForScreen(page, baseUrl, '/today')
  const habitTile = page.getByRole('button', { name: new RegExp(`^${longHabitTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })
  assert.equal(await habitTile.count(), 1, 'The long-title habit should be available to long-press.')
  await holdTile(page, habitTile)
  const habitPreview = page.getByRole('dialog', { name: longHabitTitle })
  await habitPreview.waitFor({ state: 'visible', timeout: 3_000 })
  assert.equal(await habitPreview.getByRole('heading', { name: longHabitTitle }).isVisible(), true, 'The full habit title should be readable in the expanded preview.')
  assert.equal(await habitTile.getAttribute('aria-pressed'), 'false', 'Holding a habit must not complete it.')
  const habitAudit = await auditLayout(page, '[role="dialog"]', 'long-press habit preview')
  report.scenarios.push(habitAudit)
  await page.keyboard.press('Escape')
  await habitPreview.waitFor({ state: 'hidden' })

  await waitForScreen(page, baseUrl, '/plan')
  const taskTile = page.getByRole('button', { name: `Отметить «${longTaskTitle}» выполненной` })
  await taskTile.waitFor({ state: 'visible' })
  await taskTile.scrollIntoViewIfNeeded()
  await holdTile(page, taskTile)
  const taskPreview = page.getByRole('dialog', { name: longTaskTitle })
  await taskPreview.waitFor({ state: 'visible', timeout: 3_000 })
  assert.equal(await taskPreview.getByRole('heading', { name: longTaskTitle }).isVisible(), true, 'The full task title should be readable in the expanded preview.')
  assert.equal(await taskTile.getAttribute('aria-pressed'), 'false', 'Holding a task must not complete it.')
  const taskAudit = await auditLayout(page, '[role="dialog"]', 'long-press task preview')
  report.scenarios.push(taskAudit)
  await page.keyboard.press('Escape')
  await taskPreview.waitFor({ state: 'hidden' })
  report.scenarios.push({
    label: 'Long-press previews show full habit/task text without changing completion',
    errors: [],
    checkedTextFragments: 2,
    checkedControls: 2,
  })
  console.log('Passed long-press previews for habits and tasks')
}

async function verifyPlanSections(page, baseUrl, report) {
  const shots = process.env.STRIDE_UI_SHOTS
  const sections = [
    { tab: 'tasks', label: 'Задачи', text: longTaskTitle },
    { tab: 'goals', label: 'Цели', text: longGoalTitle },
    { tab: 'habits', label: 'Привычки', text: longHabitTitle },
    { tab: 'skills', label: 'Навыки', text: 'Освой что-то новое' },
  ]
  const sectionGroup = page.getByRole('radiogroup', { name: 'План' })
  const expectSection = async (label, message) => {
    await page.waitForFunction((name) => {
      const radio = [...document.querySelectorAll('[role="radiogroup"][aria-label="План"] [role="radio"]')]
        .find((item) => item.getAttribute('aria-label') === name)
      return radio?.getAttribute('aria-checked') === 'true'
    }, label, { timeout: 5_000 }).catch(() => assert.fail(message))
  }
  const expectSelectedDay = (message) => page.waitForFunction(() => {
    const day = document.querySelector('[data-date][aria-pressed="true"]')
    const strip = day?.parentElement
    if (!day || !strip) return false
    const a = day.getBoundingClientRect()
    const b = strip.getBoundingClientRect()
    return a.left >= b.left - 1 && a.right <= b.right + 1
  }, null, { timeout: 5_000 }).catch(() => assert.fail(message))

  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme })
    for (const textScale of ['standard', 'large']) {
      await waitForScreen(page, baseUrl, '/plan')
      if (textScale === 'large') await page.addStyleTag({ content: textScaleCss })
      for (const { tab, label, text } of sections) {
        await sectionGroup.getByRole('radio', { name: label, exact: true }).click()
        await page.getByText(text, { exact: true }).first().waitFor({ state: 'visible' })
        await page.waitForTimeout(350)
        if (shots) await page.screenshot({ path: join(shots, `plan-${tab}-${theme}-${textScale}.png`) })
        const audit = await auditLayout(page, '.overflow-y-auto', `/plan ${tab}, ${theme}, ${textScale} text`)
        report.scenarios.push(audit)
        console.log(`Passed ${audit.label}`)
      }
      report.scenarios.push(await auditLayout(page, 'nav', `tab bar, ${theme}, ${textScale} text`))
    }
  }

  await page.emulateMedia({ colorScheme: 'light' })
  const tabLinks = await page.locator('nav a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))
  assert.deepEqual(tabLinks, ['/today', '/plan', '/chat', '/journal', '/recovery'], 'The tab bar should match the live app.')

  await waitForScreen(page, baseUrl, '/plan')
  await expectSelectedDay('The day strip should open on the selected day.')
  await sectionGroup.getByRole('radio', { name: 'Привычки', exact: true }).click()
  await sectionGroup.getByRole('radio', { name: 'Задачи', exact: true }).click()
  await expectSelectedDay('The day strip should still show the selected day after switching sections.')
  for (let step = 0; step < 2; step += 1) await page.getByRole('button', { name: 'Следующая неделя' }).click()
  await expectSelectedDay('The day strip should follow the selected week.')

  await waitForScreen(page, baseUrl, '/path')
  await expectSection('Цели', 'The old Path link should open Plan goals.')
  await waitForScreen(page, baseUrl, '/skills')
  await expectSection('Навыки', 'The old Skills link should open Plan skills.')
  await waitForScreen(page, baseUrl, '/path?habit=ui-regression-habit')
  await page.getByRole('dialog').first().waitFor({ state: 'visible' })
  await expectSection('Привычки', 'A habit link should keep the habits section open.')
  await waitForScreen(page, baseUrl, '/path?goal=ui-regression-goal')
  await page.getByRole('dialog').first().waitFor({ state: 'visible' })
  await expectSection('Цели', 'A goal link should keep the goals section open.')

  await waitForScreen(page, baseUrl, '/plan?tab=skills')
  await page.getByRole('button', { name: 'Создать навык' }).click()
  await page.waitForURL(/\/skill\/new$/, { timeout: 5_000 })
  await page.goBack()
  await expectSection('Навыки', 'Going back should return to the same Plan section.')
  report.scenarios.push({ label: 'Plan sections, redirects and day strip', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed Plan sections, redirects and day strip')
}

async function verifyActionFlows(page, baseUrl, report) {
  await page.emulateMedia({ colorScheme: 'light' })

  await waitForScreen(page, baseUrl, '/today')
  assert.equal(
    await page.getByRole('button', { name: 'Как прошёл день?', exact: true }).count(),
    0,
    'The mood check-in should live on the Recovery tab, not Today.',
  )
  const habitButton = page.getByRole('button', { name: /^Короткая прогулка\./ })
  assert.equal(await habitButton.count(), 1, 'The synthetic habit should be available as one toggle.')
  assert.equal(await habitButton.getAttribute('aria-pressed'), 'true', 'The synthetic habit should start completed.')
  await habitButton.click()
  await page.waitForFunction((pressed) => {
    const tile = [...document.querySelectorAll('[role="button"][aria-label]')].find((element) =>
      element.getAttribute('aria-label')?.startsWith('Короткая прогулка.'),
    )
    return tile?.getAttribute('aria-pressed') === String(pressed)
  }, false)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.overflow-y-auto').first().waitFor({ state: 'visible' })
  assert.equal(await habitButton.getAttribute('aria-pressed'), 'false', 'The habit change should survive a reload.')
  await habitButton.click()
  await page.waitForFunction((pressed) => {
    const tile = [...document.querySelectorAll('[role="button"][aria-label]')].find((element) =>
      element.getAttribute('aria-label')?.startsWith('Короткая прогулка.'),
    )
    return tile?.getAttribute('aria-pressed') === String(pressed)
  }, true)
  report.scenarios.push({ label: 'Today habit completion, undo, and reload', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed Today habit completion, undo, and reload')

  await waitForScreen(page, baseUrl, '/path')
  const goalMenu = page.locator('button[aria-haspopup="menu"]').first()
  await goalMenu.click()
  const nextStep = page.getByRole('menuitem', { name: 'Следующий шаг' })
  assert.equal(await nextStep.count(), 1, 'The goal should expose its linked next task action.')
  await nextStep.click()
  await page.waitForURL(/\/plan\?goal=ui-regression-goal(?:&|$)/, { timeout: 5_000 })
  assert.equal(new URL(page.url()).searchParams.get('goal'), 'ui-regression-goal', 'Opening the goal step should keep its goal filter.')
  const completeTask = page.getByRole('button', { name: `Отметить «${longTaskTitle}» выполненной` })
  await completeTask.waitFor({ state: 'visible' })
  report.scenarios.push({ label: 'Path goal opens its filtered Plan tasks', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed Path goal opens its filtered Plan tasks')

  await completeTask.click()
  const reopenTask = page.getByRole('button', { name: `Отметить «${longTaskTitle}» невыполненной` })
  await reopenTask.waitFor({ state: 'visible' })
  assert.equal(await reopenTask.getAttribute('aria-pressed'), 'true', 'The completed task should stay visible in place marked complete.')
  const doneTabRadio = page.getByRole('radio', { name: 'Выполнено · 1' })
  await doneTabRadio.waitFor({ state: 'visible' })
  await doneTabRadio.click()
  await reopenTask.waitFor({ state: 'visible' })
  await page.getByRole('radio', { name: 'Все по дням' }).click()
  await reopenTask.waitFor({ state: 'visible' })
  await page.getByRole('radiogroup', { name: 'Задачи дня' }).getByRole('radio', { name: 'Задачи' }).click()
  await reopenTask.waitFor({ state: 'visible' })
  await reopenTask.click()
  await completeTask.waitFor({ state: 'visible' })
  assert.equal(await completeTask.getAttribute('aria-pressed'), 'false', 'The task should be reopenable.')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await completeTask.waitFor({ state: 'visible' })
  assert.equal(await completeTask.getAttribute('aria-pressed'), 'false', 'The reopened task should remain open after reload.')
  report.scenarios.push({ label: 'Plan task completion, reopening, and reload', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed Plan task completion, reopening, and reload')

  const openTaskCreator = async () => {
    await page.getByRole('button', { name: 'Добавить' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Что создаём?' })
    await dialog.getByRole('button', { name: /Задача/ }).click()
    return page.getByRole('dialog', { name: 'Новая задача' })
  }
  const timedTaskNames = ['UI задача с отключённым напоминанием', 'UI задача с напоминанием']
  const timedTaskIds = []
  const firstTaskDialog = await openTaskCreator()
  await firstTaskDialog.getByLabel('Что сделать').fill(timedTaskNames[0])
  await firstTaskDialog.getByLabel('Время').fill('18:30')
  const reminderSwitch = firstTaskDialog.getByRole('switch', { name: 'Напоминать в это время' })
  await reminderSwitch.waitFor({ state: 'visible' })
  assert.equal(await reminderSwitch.getAttribute('aria-checked'), 'true', 'A task with a time should turn reminders on by default.')
  await reminderSwitch.click()
  assert.equal(await reminderSwitch.getAttribute('aria-checked'), 'false', 'The user should be able to opt out.')
  await firstTaskDialog.getByRole('button', { name: 'Сохранить' }).click()
  await firstTaskDialog.waitFor({ state: 'hidden' })
  const firstTimedTask = await page.evaluate(async (title) => {
    const { db } = await import('/src/db/schema.ts')
    return (await db.tasks.toArray()).find((task) => task.title === title)
  }, timedTaskNames[0])
  if (firstTimedTask?.id) timedTaskIds.push(firstTimedTask.id)
  assert.equal(firstTimedTask?.remind, false, 'An explicit opt-out should be stored.')
  assert.equal(firstTimedTask?.remindConfigured, true, 'The saved preference should be marked explicit.')

  const secondTaskDialog = await openTaskCreator()
  await secondTaskDialog.getByLabel('Что сделать').fill(timedTaskNames[1])
  await secondTaskDialog.getByLabel('Время').fill('18:30')
  const enabledReminder = secondTaskDialog.getByRole('switch', { name: 'Напоминать в это время' })
  assert.equal(await enabledReminder.getAttribute('aria-checked'), 'true', 'A second timed task should also default to reminders.')
  await secondTaskDialog.getByRole('button', { name: 'Сохранить' }).click()
  await secondTaskDialog.waitFor({ state: 'hidden' })
  const secondTimedTask = await page.evaluate(async (title) => {
    const { db } = await import('/src/db/schema.ts')
    return (await db.tasks.toArray()).find((task) => task.title === title)
  }, timedTaskNames[1])
  if (secondTimedTask?.id) timedTaskIds.push(secondTimedTask.id)
  assert.equal(secondTimedTask?.remind, true)
  assert.equal(secondTimedTask?.remindConfigured, true)
  await page.evaluate(async (ids) => {
    const { db } = await import('/src/db/schema.ts')
    await db.tasks.bulkDelete(ids.filter(Boolean))
  }, timedTaskIds)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.overflow-y-auto').first().waitFor({ state: 'visible' })
  report.scenarios.push({ label: 'Timed task reminders default on and can be disabled', errors: [], checkedTextFragments: 1, checkedControls: 2 })
  console.log('Passed timed task reminder defaults and opt-out')

  await waitForScreen(page, baseUrl, '/profile')
  await page.getByRole('button', { name: /Оформление/ }).click()
  const settingsDialog = page.getByRole('dialog')
  await settingsDialog.getByRole('radiogroup', { name: 'Тема' }).waitFor({ state: 'visible' })
  await settingsDialog.getByRole('button', { name: 'Назад' }).click()
  await settingsDialog.getByRole('button', { name: /ui@example\.test/ }).click()
  await settingsDialog.getByRole('button', { name: 'Загрузить фото' }).first().waitFor({ state: 'visible' })
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  )
  await settingsDialog.locator('input[type="file"][accept="image/*"]').setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: tinyPng,
  })
  const removeAvatarBtn = settingsDialog.getByRole('button', { name: 'Убрать фото' })
  await removeAvatarBtn.waitFor({ state: 'visible' })
  const profileAvatarAudit = await auditLayout(page, '[role="dialog"]', 'profile avatar settings sheet')
  report.scenarios.push(profileAvatarAudit)
  console.log(`Passed ${profileAvatarAudit.label}`)
  await removeAvatarBtn.click()
  await removeAvatarBtn.waitFor({ state: 'hidden' })
  await page.keyboard.press('Escape')
  await settingsDialog.waitFor({ state: 'hidden' })
  report.scenarios.push({ label: 'Profile settings open, expand, and close', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed Profile settings open, expand, and close')
}

async function verifyOverdueTaskFlow(page, baseUrl, report) {
  await page.emulateMedia({ colorScheme: 'light' })
  await waitForScreen(page, baseUrl, '/today')
  const dates = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    const now = new Date()
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-')
    const shiftDate = (date, offset) => {
      const value = new Date(`${date}T12:00:00`)
      value.setDate(value.getDate() + offset)
      return [
        value.getFullYear(),
        String(value.getMonth() + 1).padStart(2, '0'),
        String(value.getDate()).padStart(2, '0'),
      ].join('-')
    }
    const task = (id, title, date, overrides = {}) => ({
      id,
      title,
      note: null,
      date,
      time: null,
      durationMin: null,
      priority: 2,
      status: 'open',
      completedAt: null,
      goalId: null,
      habitId: null,
      skillId: null,
      practiceKey: null,
      repeat: 'none',
      seriesId: null,
      remind: false,
      sortOrder: 0,
      createdAt: today,
      ...overrides,
    })
    const targetDate = shiftDate(today, 3)
    await db.tasks.bulkPut([
      task('ui-overdue-old', 'Старая задача', shiftDate(today, -3), { goalId: 'ui-regression-goal' }),
      task('ui-overdue-mid', 'Позавчерашняя задача', shiftDate(today, -2)),
      task('ui-overdue-recent', 'Вчерашняя задача', shiftDate(today, -1)),
      task('ui-overdue-done', 'Уже закрытая задача', shiftDate(today, -2), { status: 'done', completedAt: now.toISOString() }),
      task('ui-overdue-someday', 'Задача без срока', null),
      task('ui-overdue-cancelled', 'Снятая задача', shiftDate(today, -1), { status: 'cancelled' }),
    ])
    return { today, targetDate }
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.splash').waitFor({ state: 'detached' })

  const notice = page.getByRole('button', { name: /Незавершённые задачи/ })
  await notice.waitFor({ state: 'visible', timeout: 5_000 })
  assert.equal(await notice.getByText('3 задачи просрочены').isVisible(), true, 'Only open dated tasks from previous days should be counted.')
  const noticeIsAboveHabits = await page.evaluate(() => {
    const overdue = document.querySelector('[aria-label*="Незавершённые задачи"]')
    const habits = [...document.querySelectorAll('h2')].find((heading) => heading.textContent?.trim() === 'Привычки')
    return Boolean(overdue && habits && (overdue.compareDocumentPosition(habits) & Node.DOCUMENT_POSITION_FOLLOWING))
  })
  assert.equal(noticeIsAboveHabits, true, 'The overdue-task tile should appear above the Habits section.')
  await notice.click()

  const sheet = page.getByRole('dialog', { name: 'Незавершённые задачи' })
  await sheet.waitFor({ state: 'visible' })
  const sheetBounds = await sheet.boundingBox()
  assert.ok(sheetBounds && sheetBounds.height < 800, `Overdue task list should remain a bottom sheet, not fullscreen (got ${JSON.stringify(sheetBounds)}).`)
  assert.equal(await sheet.locator('h3').count(), 3, 'Open overdue tasks should be grouped by their original dates.')
  await sheet.getByRole('button', { name: 'Отметить «Старая задача» выполненной' }).waitFor({ state: 'visible' })
  await sheet.getByRole('button', { name: 'Отметить «Позавчерашняя задача» выполненной' }).waitFor({ state: 'visible' })
  await sheet.getByRole('button', { name: 'Отметить «Вчерашняя задача» выполненной' }).waitFor({ state: 'visible' })

  const layoutAudit = await auditLayout(page, '[role="dialog"]', 'overdue task bottom sheet')
  report.scenarios.push(layoutAudit)
  console.log(`Passed ${layoutAudit.label}`)

  const oldTaskMenu = sheet.getByRole('button', { name: 'Действия: Старая задача' })
  await oldTaskMenu.click()
  const menu = page.getByRole('menu')
  for (const action of ['На сегодня', 'На завтра', 'Выбрать дату', 'Изменить', 'Удалить']) {
    await menu.getByRole('menuitem', { name: action }).waitFor({ state: 'visible' })
  }
  await menu.getByRole('menuitem', { name: 'Удалить' }).click()
  const confirmDelete = page.getByRole('dialog', { name: 'Удалить «Старая задача»?' })
  await confirmDelete.waitFor({ state: 'visible' })
  await confirmDelete.getByRole('button', { name: 'Отмена' }).click()
  await confirmDelete.waitFor({ state: 'hidden' })

  await oldTaskMenu.click()
  await page.getByRole('menu').getByRole('menuitem', { name: 'Выбрать дату' }).click()
  const dateInput = sheet.getByLabel('Новая дата')
  await dateInput.fill(dates.targetDate)
  await sheet.getByRole('button', { name: 'Перенести' }).click()
  await page.waitForFunction(async ({ id, date }) => {
    const { db } = await import('/src/db/schema.ts')
    return (await db.tasks.get(id))?.date === date
  }, { id: 'ui-overdue-old', date: dates.targetDate })
  const movedTask = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    return db.tasks.get('ui-overdue-old')
  })
  assert.equal(movedTask.postponedCount, 1, 'Choosing a later date should use the normal reschedule tracking.')
  await sheet.getByRole('button', { name: 'Отметить «Старая задача» выполненной' }).waitFor({ state: 'hidden' })
  report.scenarios.push({ label: 'Overdue task can be moved to a chosen future date with undo support', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed overdue task custom-date rescheduling')

  const recentTaskMenu = sheet.getByRole('button', { name: 'Действия: Вчерашняя задача' })
  await recentTaskMenu.click()
  await page.getByRole('menu').getByRole('menuitem', { name: 'На сегодня' }).click()
  await page.waitForFunction(async ({ id, date }) => {
    const { db } = await import('/src/db/schema.ts')
    return (await db.tasks.get(id))?.date === date
  }, { id: 'ui-overdue-recent', date: dates.today })

  await sheet.getByRole('button', { name: 'Отметить «Позавчерашняя задача» выполненной' }).click()
  await sheet.waitFor({ state: 'hidden' })
  await notice.waitFor({ state: 'detached' })
  const resolvedTask = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    return db.tasks.get('ui-overdue-mid')
  })
  assert.equal(resolvedTask.status, 'done', 'Completing an overdue task should remove it from the warning.')

  const bulkDates = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    const now = new Date()
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-')
    const shiftDate = (date, offset) => {
      const value = new Date(`${date}T12:00:00`)
      value.setDate(value.getDate() + offset)
      return [
        value.getFullYear(),
        String(value.getMonth() + 1).padStart(2, '0'),
        String(value.getDate()).padStart(2, '0'),
      ].join('-')
    }
    const oldDate = shiftDate(today, -2)
    const recentDate = shiftDate(today, -1)
    const makeTask = (id, date) => ({
      id,
      title: id,
      note: null,
      date,
      time: null,
      durationMin: null,
      priority: 2,
      status: 'open',
      completedAt: null,
      goalId: null,
      habitId: null,
      skillId: null,
      practiceKey: null,
      repeat: 'none',
      seriesId: null,
      remind: false,
      sortOrder: 0,
      createdAt: today,
    })
    await db.tasks.bulkPut([
      makeTask('ui-bulk-old', oldDate),
      makeTask('ui-bulk-recent', recentDate),
    ])
    return { today, oldDate, recentDate, targetDate: shiftDate(today, 4) }
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.splash').waitFor({ state: 'detached' })
  const bulkNotice = page.getByRole('button', { name: /Незавершённые задачи/ })
  await bulkNotice.waitFor({ state: 'visible' })
  await bulkNotice.click()
  const bulkSheet = page.getByRole('dialog', { name: 'Незавершённые задачи' })
  await bulkSheet.getByRole('button', { name: 'Перенести все (2)' }).click()
  await bulkSheet.getByLabel('Общая дата').fill(bulkDates.targetDate)
  const bulkAudit = await auditLayout(page, '[role="dialog"]', 'bulk overdue date picker')
  report.scenarios.push(bulkAudit)
  console.log(`Passed ${bulkAudit.label}`)
  await bulkSheet.getByRole('button', { name: 'Перенести все (2)' }).click()
  await bulkSheet.waitFor({ state: 'hidden' })
  const bulkToast = page.getByRole('status').filter({ hasText: 'Перенесено задач: 2' })
  await bulkToast.waitFor({ state: 'visible' })
  await page.waitForFunction(async ({ ids, date }) => {
    const { db } = await import('/src/db/schema.ts')
    const tasks = await Promise.all(ids.map((id) => db.tasks.get(id)))
    return tasks.every((task) => task?.date === date && task.postponedCount === 1)
  }, { ids: ['ui-bulk-old', 'ui-bulk-recent'], date: bulkDates.targetDate })
  await bulkToast.getByRole('button', { name: 'Отменить' }).click()
  await page.waitForFunction(async ({ ids, dates }) => {
    const { db } = await import('/src/db/schema.ts')
    const tasks = await Promise.all(ids.map((id) => db.tasks.get(id)))
    return tasks[0]?.date === dates[0] && tasks[1]?.date === dates[1] &&
      tasks.every((task) => task?.postponedCount === undefined)
  }, { ids: ['ui-bulk-old', 'ui-bulk-recent'], dates: [bulkDates.oldDate, bulkDates.recentDate] })
  await page.getByRole('button', { name: /Незавершённые задачи/ }).waitFor({ state: 'visible' })
  report.scenarios.push({ label: 'Bulk overdue move shares a date and Undo restores every task', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed bulk overdue rescheduling and Undo')

  await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    await db.tasks.bulkDelete([
      'ui-overdue-old',
      'ui-overdue-mid',
      'ui-overdue-recent',
      'ui-overdue-done',
      'ui-overdue-someday',
      'ui-overdue-cancelled',
      'ui-bulk-old',
      'ui-bulk-recent',
    ])
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.splash').waitFor({ state: 'detached' })
  report.scenarios.push({ label: 'Overdue warning clears after tasks are rescheduled or completed', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed overdue task reschedule, completion, and cleanup')
}

async function verifyCreatorFlows(page, baseUrl, report) {
  await page.emulateMedia({ colorScheme: 'light' })

  await waitForScreen(page, baseUrl, '/habit/new')
  const habitAudit = await auditLayout(page, '.overflow-y-auto', 'habit creator, light theme')
  report.scenarios.push(habitAudit)
  console.log(`Passed ${habitAudit.label}`)
  const habitName = page.getByPlaceholder('Например: читать, бегать, медитировать')
  await page.getByLabel('Выбери цель').selectOption('ui-regression-goal')
  await page.getByRole('button', { name: 'Использовать как основу', exact: true }).click()
  assert.equal(await habitName.inputValue(), longGoalTitle, 'The habit title should start from the selected goal.')
  const openCatalog = page.getByRole('button', { name: 'Выбрать вариант из каталога', exact: true })
  assert.equal(await openCatalog.isVisible(), true, 'The catalog should stay available but collapsed when goal suggestions exist.')
  await openCatalog.click()
  const healthChip = page.getByRole('button', { name: 'Здоровье', exact: true })
  await healthChip.click()
  assert.equal(await healthChip.getAttribute('aria-pressed'), 'true', 'The selected habit category should stay visible.')
  await page.getByText('Несколько простых вариантов для темы «Здоровье»', { exact: true }).waitFor({ state: 'visible' })
  await habitName.fill('Моя привычка')
  assert.equal(await habitName.inputValue(), 'Моя привычка', 'A goal-based title should remain editable as a custom habit.')
  report.scenarios.push({ label: 'Habit focus recommendations and custom path', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed Habit focus recommendations and custom path')

  await waitForScreen(page, baseUrl, '/skill/new')
  const skillAudit = await auditLayout(page, '.overflow-y-auto', 'skill creator, selected goal')
  report.scenarios.push(skillAudit)
  console.log(`Passed ${skillAudit.label}`)
  const goalChoice = page.getByRole('button').filter({ hasText: longGoalTitle }).first()
  await goalChoice.click()
  const skillName = page.getByPlaceholder('Гитара, английский, рисование…')
  assert.equal(await skillName.inputValue(), longGoalTitle, 'The selected active goal should seed an editable skill title.')
  await skillName.fill('Английский')
  assert.equal(await skillName.inputValue(), 'Английский', 'The skill title should remain editable.')
  report.scenarios.push({ label: 'Skill creator starts from active goal', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed Skill creator starts from active goal')

  await waitForScreen(page, baseUrl, '/path')
  await page.getByRole('button', { name: 'Добавить', exact: true }).first().click()
  await page.getByRole('dialog', { name: 'Что создаём?' }).getByRole('button', { name: /^Цель\./ }).click()
  const goalDialog = page.getByRole('dialog', { name: 'Новая цель' })
  await goalDialog.waitFor({ state: 'visible' })
  const goalAudit = await auditLayout(page, '[role="dialog"]', 'new goal sheet with selected habit')
  report.scenarios.push(goalAudit)
  console.log(`Passed ${goalAudit.label}`)
  await goalDialog.getByRole('button', { name: 'Привычка: Короткая прогулка', exact: true }).click()
  assert.equal(await goalDialog.getByRole('textbox', { name: 'Цель', exact: true }).inputValue(), 'Сделать привычку «Короткая прогулка» устойчивой', 'The new goal should seed its title from an existing habit.')
  assert.equal(await goalDialog.getByLabel('Первый шаг').inputValue(), 'Выйти на две минуты', 'The new goal should retain its first linked activity step.')
  assert.equal(await goalDialog.getByRole('button', { name: 'Свернуть', exact: true }).getAttribute('aria-expanded'), 'true', 'Starting from an activity should reveal the linked details.')
  assert.equal(await goalDialog.locator('select[aria-label="Привычка"]').inputValue(), 'ui-regression-habit', 'The activity should be linked to the goal draft.')
  report.scenarios.push({ label: 'Goal creator keeps optional details and activity links', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed Goal creator keeps optional details and activity links')
  await page.keyboard.press('Escape')
  await goalDialog.waitFor({ state: 'hidden' })
}

/** Тренажёры «Опоры» свёрнуты; раскрываем, если ещё закрыты. */
async function openTrainers(page) {
  const toggle = page.locator('button[aria-controls="recovery-trainers"]')
  // Сценарий настроек «Опоры» выключает личный план — включаем его снова.
  const createPlan = page.getByRole('button').filter({ hasText: 'Создать личный план' }).first()
  await toggle.or(createPlan).first().waitFor({ state: 'visible', timeout: 10_000 })
  if (await createPlan.isVisible()) await createPlan.click()
  await toggle.waitFor({ state: 'visible', timeout: 10_000 })
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
  await page.locator('#recovery-trainers').waitFor({ state: 'visible' })
}

async function verifyRecoveryFlows(page, baseUrl, report) {
  await waitForScreen(page, baseUrl, '/recovery')

  const moodTracker = page.getByRole('region', { name: 'Самочувствие' })
  await moodTracker.waitFor({ state: 'visible' })
  await moodTracker.getByRole('button', { name: 'Отметить', exact: true }).click()
  const moodDialog = page.getByRole('dialog', { name: 'Самочувствие' })
  const moodAudit = await auditLayout(page, '[role="dialog"]', 'mood tracker input sheet')
  report.scenarios.push(moodAudit)
  console.log(`Passed ${moodAudit.label}`)
  await moodDialog.getByRole('button', { name: 'Хорошо: 4 из 5' }).click()
  await moodDialog.getByRole('button', { name: 'Энергия: 3 из 5' }).click()
  await moodDialog.getByRole('button', { name: 'Стресс: 2 из 5' }).click()
  await moodDialog.getByLabel('Что могло повлиять? Необязательно').fill('Спал лучше обычного')
  await moodDialog.getByRole('button', { name: 'Готово', exact: true }).click()
  await page.getByRole('status').getByText('Отметка сохранена', { exact: true }).waitFor({ state: 'visible' })
  const savedReflection = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    const now = new Date()
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    return db.reflections.get(date)
  })
  assert.deepEqual(
    { mood: savedReflection?.mood, energy: savedReflection?.energy, stress: savedReflection?.stress, note: savedReflection?.note },
    { mood: 4, energy: 3, stress: 2, note: 'Спал лучше обычного' },
    'The tracker should save all three ratings and the optional note.',
  )
  await moodTracker.getByRole('button', { name: 'Показать записи' }).click()
  await moodTracker.getByText('Энергия: 3/5', { exact: true }).waitFor({ state: 'visible' })
  await moodTracker.getByText('Стресс: 2/5', { exact: true }).waitFor({ state: 'visible' })

  const initialUrgeCount = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    return db.urgesLog.count()
  })
  await page.getByRole('button', { name: /^SOS · Серфинг тяги/ }).click()
  await page.waitForURL(/\/sos(?:$|[?#])/, { timeout: 5_000 })
  await page.getByText('Назови импульс', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 })
  await page.getByRole('button', { name: 'Дальше', exact: true }).click()
  await page.getByRole('button', { name: 'Дальше', exact: true }).click()
  await page.getByRole('button', { name: 'Дальше', exact: true }).click()
  await page.getByRole('button', { name: 'Завершить раньше', exact: true }).click()
  await page.getByRole('heading', { name: 'Пауза завершена', exact: true }).waitFor({ state: 'visible', timeout: 5_000 })
  report.scenarios.push(await auditLayout(page, '.overflow-y-auto', 'SOS neutral pause completion'))
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await page.getByText('Назови импульс', { exact: true }).waitFor({ state: 'visible', timeout: 5_000 })
  await page.getByRole('button', { name: 'Дальше', exact: true }).click()
  await page.getByRole('button', { name: 'Дальше', exact: true }).click()
  await page.getByRole('button', { name: 'Дальше', exact: true }).click()
  await page.getByRole('button', { name: 'Завершить раньше', exact: true }).click()
  await page.getByRole('button', { name: 'Закрыть без записи', exact: true }).click()
  await page.waitForURL(/\/recovery(?:$|[?#])/, { timeout: 5_000 })
  const urgeCountAfterClose = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    return db.urgesLog.count()
  })
  assert.equal(urgeCountAfterClose, initialUrgeCount, 'Repeating and closing SOS without saving must not create urge records.')

  await openTrainers(page)
  const trainersAudit = await auditLayout(page, '.overflow-y-auto', 'recovery trainers expanded')
  report.scenarios.push(trainersAudit)
  console.log(`Passed ${trainersAudit.label}`)
  const safetyPractice = page.getByRole('button').filter({ hasText: 'План на трудный момент' }).first()
  await safetyPractice.click()
  const safetyDialog = page.getByRole('dialog')
  await safetyDialog.getByRole('heading', { name: 'План безопасности', level: 2 }).waitFor({ state: 'visible' })
  await safetyDialog.getByRole('button', { name: 'Голод' }).click()
  await safetyDialog.getByText('Если подходит, поешь и выпей воды; потом проверь, что изменилось.').waitFor({ state: 'visible' })
  await safetyDialog.getByRole('button', { name: 'План просмотрен' }).click()
  await safetyDialog.waitFor({ state: 'hidden' })
  await safetyDialog.waitFor({ state: 'hidden' })
  const completedPractices = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    return (await db.recoveryPlan.get('me'))?.practiceHistory ?? []
  })
  assert(completedPractices.some((entry) => entry.practiceKey === 'safety'), 'Completing the safety plan should be recorded locally.')

  const haltPractice = page.getByRole('button').filter({ hasText: 'Проверка HALT' }).first()
  await haltPractice.click()
  const haltDialog = page.getByRole('dialog')
  await haltDialog.getByRole('button', { name: 'Отметить проверку HALT' }).click()
  await haltDialog.waitFor({ state: 'hidden' })
  const haltRecords = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    return (await db.recoveryPlan.get('me'))?.practiceHistory ?? []
  })
  assert(haltRecords.some((entry) => entry.practiceKey === 'halt'), 'Completing HALT should be recorded locally.')

  await page.getByRole('button', { name: 'Действия: Проверка HALT' }).click()
  await page.getByRole('menuitem', { name: 'Добавить в задачи' }).click()
  await page.getByRole('status').getByText('Практика добавлена в задачи').waitFor({ state: 'visible' })

  const urgePractice = page.getByRole('button').filter({ hasText: 'Отметить тягу' }).first()
  await urgePractice.click()
  const urgeDialog = page.getByRole('dialog')
  await urgeDialog.getByRole('heading', { name: 'Замерить тягу' }).waitFor({ state: 'visible' })
  await urgeDialog.getByLabel('Что тянет').fill('Синтетическая запись для проверки')
  await urgeDialog.getByRole('button', { name: 'Сохранить' }).click()
  await urgeDialog.waitFor({ state: 'hidden' })
  await page.getByRole('status').getByText('Запись добавлена в журнал').waitFor({ state: 'visible' })

  for (const { buttonTitle, dialogTitle } of [
    { buttonTitle: 'Разобрать событие', dialogTitle: 'Разбор срыва' },
    { buttonTitle: 'Запись о мысли', dialogTitle: 'Дневник мыслей' },
  ]) {
    const practice = page.getByRole('button').filter({ hasText: buttonTitle }).first()
    await practice.click()
    const dialog = page.getByRole('dialog', { name: dialogTitle })
    await dialog.getByRole('heading', { name: dialogTitle }).waitFor({ state: 'visible' })
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
  }

  const thoughtHubTile = page.getByRole('button').filter({ hasText: 'Запись о мысли' }).first()
  await thoughtHubTile.click()
  const thoughtHubDialog = page.getByRole('dialog', { name: 'Дневник мыслей' })
  await thoughtHubDialog.waitFor({ state: 'visible' })
  await thoughtHubDialog.getByRole('button', { name: /Записать мысль/ }).click()
  await thoughtHubDialog.waitFor({ state: 'hidden' })
  const thoughtFormDialog = page.getByRole('dialog', { name: 'Дневник мысли' })
  await thoughtFormDialog.getByRole('heading', { name: 'Дневник мысли' }).waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await thoughtFormDialog.waitFor({ state: 'hidden' })

  const distortionsTile = page.getByRole('button', { name: /^Тенденции по Мангеру\./ })
  await distortionsTile.waitFor({ state: 'visible' })
  await distortionsTile.click()
  const distortionsDialog = page.getByRole('dialog', { name: 'Психологические тенденции по Мангеру' })
  await distortionsDialog.waitFor({ state: 'visible' })
  const distortionsAudit = await auditLayout(page, '[role="dialog"]', 'Munger tendencies trainer sheet')
  report.scenarios.push(distortionsAudit)
  console.log(`Passed ${distortionsAudit.label}`)
  assert.equal(
    await distortionsDialog.getByRole('button', { name: /^Открыть упражнение:/ }).count(),
    25,
    'The Munger trainer should show every tendency in the catalog.',
  )
  await distortionsDialog.getByRole('button', { name: 'Открыть упражнение: Сверхреакция на награду и наказание' }).click()
  await distortionsDialog.getByText('После одного яркого успеха я резко увеличил объём работы, хотя условия не изменились.', { exact: true }).waitFor({ state: 'visible' })
  assert.equal(await distortionsDialog.getByRole('button', { name: 'Создать нейтральный вымышленный пример для выбранной тенденции' }).count(), 0, 'The AI example must stay unavailable when coach consent is disabled.')
  await distortionsDialog.getByRole('button', { name: 'Смешанная тренировка' }).click()
  const correctAnswers = [
    'Сверхреакция на награду и наказание',
    'Симпатия и любовь',
    'Неприязнь и ненависть',
    'Избегание сомнений',
    'Избегание непоследовательности',
  ]
  for (let index = 0; index < correctAnswers.length; index++) {
    await distortionsDialog.getByRole('button', { name: `Вариант ответа: ${correctAnswers[index]}` }).click()
    await distortionsDialog.getByRole('button', {
      name: index === correctAnswers.length - 1 ? 'Завершить раунд' : 'Следующий пример',
      exact: true,
    }).click()
  }
  await distortionsDialog.getByRole('heading', { name: 'Раунд завершён', level: 2 }).waitFor({ state: 'visible' })
  await distortionsDialog.getByRole('button', { name: 'Сохранить практику' }).click()
  await distortionsDialog.getByText('Практика сохранена в истории Опоры.', { exact: true }).waitFor({ state: 'visible' })
  const distortionPracticeRecords = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    return (await db.recoveryPlan.get('me'))?.practiceHistory ?? []
  })
  assert.equal(
    distortionPracticeRecords.filter((entry) => entry.practiceKey === 'cognitiveDistortions').length,
    1,
    'Completing a cognitive-distortion round should save one correctly categorized local practice.',
  )
  await page.keyboard.press('Escape')
  await distortionsDialog.waitFor({ state: 'hidden' })

  const casinoTile = page.getByRole('button', { name: /^Анти-казино · Рентген\./ })
  await casinoTile.waitFor({ state: 'visible' })
  await casinoTile.click()
  const casinoDialog = page.getByRole('dialog', { name: 'Деконструктор казино' })
  await casinoDialog.waitFor({ state: 'visible' })
  const casinoAudit = await auditLayout(page, '[role="dialog"]', 'Casino deconstructor trainer sheet')
  report.scenarios.push(casinoAudit)
  console.log(`Passed ${casinoAudit.label}`)
  await casinoDialog.getByRole('radio', { name: 'Плёнка' }).click()
  await casinoDialog.getByRole('radio', { name: 'Цена' }).click()
  await casinoDialog.getByRole('radio', { name: 'Практика' }).click()
  await casinoDialog.getByRole('radio', { name: 'Стоп-кран 15 мин' }).waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await casinoDialog.waitFor({ state: 'hidden' })

  const logicTile = page.getByRole('button', { name: /^Логика · Основы и практика\./ })
  await logicTile.waitFor({ state: 'visible' })
  await logicTile.click()
  const logicDialog = page.getByRole('dialog', { name: 'Логика: теория и тренажёр' })
  await logicDialog.waitFor({ state: 'visible' })
  const logicAudit = await auditLayout(page, '[role="dialog"]', 'logic trainer sheet')
  report.scenarios.push(logicAudit)
  console.log(`Passed ${logicAudit.label}`)
  await logicDialog.getByRole('button', { name: /Закон тождества/ }).first().click()
  await logicDialog.getByRole('button', { name: 'Назад' }).click()
  await logicDialog.getByRole('radio', { name: 'Схемы' }).click()
  await logicDialog.getByRole('radio', { name: 'Практика' }).click()
  await page.keyboard.press('Escape')
  await logicDialog.waitFor({ state: 'hidden' })

  const motivationTile = page.getByRole('button', { name: /^Мотивация к изменениям\./ })
  await motivationTile.waitFor({ state: 'visible' })
  await motivationTile.click()
  const motivationDialog = page.getByRole('dialog', { name: 'Мотивация и выбор' })
  await motivationDialog.waitFor({ state: 'visible' })
  await motivationDialog.getByText('Записи хранятся на устройстве', { exact: false }).waitFor({ state: 'visible' })
  const motivationAudit = await auditLayout(page, '[role="dialog"]', 'motivation interview intro sheet')
  report.scenarios.push(motivationAudit)
  console.log(`Passed ${motivationAudit.label}`)
  await motivationDialog.getByRole('button', { name: 'Начать разбор' }).click()
  const motivationQuestionAudit = await auditLayout(page, '[role="dialog"]', 'motivation interview question sheet')
  report.scenarios.push(motivationQuestionAudit)
  console.log(`Passed ${motivationQuestionAudit.label}`)
  await motivationDialog.getByLabel('Что ты хотел бы изменить сейчас?').fill('Не играть вечером')
  await motivationDialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await motivationDialog.getByLabel('Что ситуация даёт тебе в моменте?').fill('Отвлечение')
  await motivationDialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await motivationDialog.getByLabel('Что в этой ситуации тебя уже не устраивает?').fill('Тревога после игры')
  await motivationDialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await motivationDialog.getByRole('button', { name: 'Не хочу оценивать важность' }).click()
  await motivationDialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await motivationDialog.getByRole('button', { name: 'Не хочу оценивать уверенность' }).click()
  await motivationDialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await motivationDialog.getByLabel('С чем важным для тебя связан этот выбор?').fill('Спокойствие')
  await motivationDialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await motivationDialog.getByRole('button', { name: /^HALT/ }).click()
  await motivationDialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await motivationDialog.getByText('Твои ответы и выбор', { exact: true }).waitFor({ state: 'visible' })
  await motivationDialog.getByRole('button', { name: 'Сохранить разбор' }).click()
  await motivationDialog.getByText('Разбор сохранён', { exact: true }).waitFor({ state: 'visible' })
  assert.equal(
    await motivationDialog.getByRole('button', { name: 'Отправить эту сессию Наставнику' }).count(),
    0,
    'The AI handoff must stay unavailable when coach consent is disabled.',
  )
  const savedMotivation = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    return (await db.recoveryPlan.get('me'))?.motivationSessions ?? []
  })
  assert.equal(savedMotivation.length, 1, 'Saving an MI session should persist one local record.')
  assert.equal(savedMotivation[0].confidence, null, 'Skipped ratings must not be stored as a neutral score.')
  await motivationDialog.getByRole('button', { name: 'Открыть выбранный шаг' }).click()
  await page.getByRole('button', { name: 'Отметить проверку HALT' }).waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  const haltSheet = page.getByRole('dialog')
  await haltSheet.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: /^Мотивация к изменениям\./ }).click()
  const followUpDialog = page.getByRole('dialog', { name: 'Мотивация и выбор' })
  await followUpDialog.getByText('Удалось попробовать прошлый шаг?', { exact: true }).waitFor({ state: 'visible' })
  await followUpDialog.getByRole('button', { name: 'Попробовал частично' }).click()
  await followUpDialog.getByText('Отметку сохранил', { exact: true }).waitFor({ state: 'visible' })
  const followedUpMotivation = await page.evaluate(async () => {
    const { db } = await import('/src/db/schema.ts')
    return (await db.recoveryPlan.get('me'))?.motivationSessions ?? []
  })
  assert.equal(followedUpMotivation[0].followUp, 'partial', 'A follow-up should update the local session without deleting it.')
  await page.keyboard.press('Escape')
  await followUpDialog.waitFor({ state: 'hidden' })
  await page.goto(`${baseUrl}/recovery?open=motivation`, { waitUntil: 'domcontentloaded' })
  const directMotivationDialog = page.getByRole('dialog', { name: 'Мотивация и выбор' })
  await directMotivationDialog.waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await directMotivationDialog.waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: /^Coping-карты\./ }).first().click()
  const copingHub = page.getByRole('dialog', { name: 'Coping-карты' })
  await copingHub.getByRole('heading', { name: 'Coping-карты' }).waitFor({ state: 'visible' })
  await copingHub.getByRole('button', { name: /^Новая Coping-карта\./ }).click()
  await copingHub.waitFor({ state: 'hidden' })
  const copingEditor = page.getByRole('dialog', { name: 'Новая Coping-карта' })
  await copingEditor.getByRole('heading', { name: 'Новая Coping-карта' }).waitFor({ state: 'visible' })
  await copingEditor.getByLabel('Название').fill('Вечерний баланс')
  await copingEditor.getByLabel('Когда срабатывает').fill('Усталость в 21:00')
  await copingEditor.getByLabel('Опорная мысль').fill('Импульс пройдёт через 10 минут')
  await copingEditor.getByLabel('Шаг прямо сейчас').fill('Выпить стакан воды')
  await copingEditor.getByRole('button', { name: 'Сохранить' }).click()
  await copingEditor.waitFor({ state: 'hidden' })
  await copingHub.waitFor({ state: 'visible' })
  await copingHub.getByRole('button', { name: /^Вечерний баланс\./ }).waitFor({ state: 'visible' })
  const copingHubAudit = await auditLayout(page, '[role="dialog"]', 'coping cards hub sheet')
  report.scenarios.push(copingHubAudit)
  console.log(`Passed ${copingHubAudit.label}`)
  await copingHub.getByRole('button', { name: /^Вечерний баланс\./ }).click()
  await copingHub.waitFor({ state: 'hidden' })
  const copingViewer = page.getByRole('dialog', { name: 'Вечерний баланс' })
  await copingViewer.getByRole('heading', { name: 'Вечерний баланс' }).waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await copingViewer.waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: 'Настройки восстановления' }).click()
  const settingsDialog = page.getByRole('dialog')
  await settingsDialog.getByRole('heading', { name: 'Настройки восстановления' }).waitFor({ state: 'visible' })
  assert.equal(await settingsDialog.getByLabel('Дата отказа от игры').count(), 1, 'Recovery settings should retain the start-date control.')
  assert.equal(await settingsDialog.getByLabel('Средний расход в день').count(), 1, 'Recovery settings should retain the daily-spend control.')
  await settingsDialog.getByRole('switch', { name: 'Мой план поддержки' }).click()
  await page.getByRole('button').filter({ hasText: 'Создать личный план' }).first().waitFor({ state: 'visible' })
  await page.getByRole('button', { name: /^SOS · Серфинг тяги/ }).waitFor({ state: 'visible' })

  report.scenarios.push({ label: 'Recovery SOS, safety, practice, journal, and settings flows', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed Recovery SOS, safety, practice, journal, and settings flows')
}

async function verifyCoachChatFlow(page, baseUrl, report) {
  await page.goto(`${baseUrl}/today`, { waitUntil: 'domcontentloaded' })
  const openChatBtn = page.getByRole('button', { name: 'Открыть чат с Наставником' }).first()
  await openChatBtn.waitFor({ state: 'visible', timeout: 10_000 })
  await openChatBtn.click()

  const chatDialog = page.getByRole('dialog', { name: 'Наставник' })
  await chatDialog.waitFor({ state: 'visible', timeout: 10_000 })

  const box = await chatDialog.boundingBox()
  assert.ok(box && box.height >= 840 && box.width >= 370, `Coach chat sheet should be full-screen (got ${JSON.stringify(box)}).`)
  await chatDialog.getByRole('heading', { name: 'Давай знакомиться', exact: true }).waitFor({ state: 'visible', timeout: 5_000 })
  assert.ok(await chatDialog.locator('.mentor-orbit[data-state="welcome"]').isVisible(), 'Coach welcome should display the orbit visual.')

  const chatAudit = await auditLayout(page, '[role="dialog"]', 'fullscreen coach chat sheet')
  report.scenarios.push(chatAudit)
  console.log(`Passed ${chatAudit.label}`)

  const applyButtons = chatDialog.getByRole('button', { name: 'Применить' })
  if (await applyButtons.count() > 0) {
    await applyButtons.first().click()
    const deleteBtn = chatDialog.getByRole('button', { name: 'Удалить добавленное' }).first()
    if (await deleteBtn.count() > 0) {
      await deleteBtn.waitFor({ state: 'visible', timeout: 5_000 })
      const inspectCount = await chatDialog.getByRole('button', { name: 'Посмотреть или изменить' }).count()
      assert.ok(inspectCount >= 1, 'Applied proposal should expose the inspect button when a created target exists.')
      await deleteBtn.click()
      await deleteBtn.waitFor({ state: 'hidden', timeout: 5_000 })
    }
  }

  const shots = process.env.STRIDE_UI_SHOTS
  if (shots) await page.screenshot({ path: join(shots, 'chat.png') })
  await page.keyboard.press('Escape')
  await chatDialog.waitFor({ state: 'hidden', timeout: 5_000 })

  // Страница /chat в обеих темах, при крупном шрифте и на компактной высоте 375×667.
  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme })
    for (const textScale of ['standard', 'large']) {
      await page.goto(`${baseUrl}/chat`, { waitUntil: 'domcontentloaded' })
      await page.locator('.mentor-panel').waitFor({ state: 'visible', timeout: 10_000 })
      if (textScale === 'large') await page.addStyleTag({ content: textScaleCss })
      await page.waitForTimeout(200)
      if (shots) await page.screenshot({ path: join(shots, `chat-page-${theme}-${textScale}.png`) })
      const pageAudit = await auditLayout(page, '.mentor-panel', `/chat page, ${theme}, ${textScale} text`)
      report.scenarios.push(pageAudit)
      console.log(`Passed ${pageAudit.label}`)
    }
  }
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 375, height: 667 })
  await page.goto(`${baseUrl}/chat`, { waitUntil: 'domcontentloaded' })
  await page.locator('.mentor-panel').waitFor({ state: 'visible', timeout: 10_000 })
  await page.waitForTimeout(200)
  report.scenarios.push(await auditLayout(page, '.mentor-panel', '/chat page, compact 375x667'))
  await page.setViewportSize({ width: 375, height: 844 })

  // Карта КПТ и память открываются по ссылке на источник ответа.
  await page.goto(`${baseUrl}/chat?open=formulation`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('radio', { name: 'Память', exact: true }).click()
  await page.getByRole('button', { name: 'Характер', exact: true }).click()
  await page.getByLabel('Например: по средам созвоны до 21:00').fill('Люблю короткие утренние шаги')
  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  await page.getByText('Люблю короткие утренние шаги').first().waitFor({ state: 'visible', timeout: 5_000 })
  const memoryAudit = await auditLayout(page, '.mentor-panel', 'coach memory page')
  report.scenarios.push(memoryAudit)
  console.log(`Passed ${memoryAudit.label}`)
}

async function verifyDeepSeekTileAdvice(page, baseUrl, report) {
  const adviceRequests = []
  const settings = {
    enabled: true,
    push: false,
    tone: 'direct',
    consent_at: '2026-11-22T12:00:00.000Z',
    pacing: null,
    pacing_at: null,
  }

  await page.route('**/api/telegram/coach/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/settings')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ settings }),
      })
      return
    }
    if (url.pathname.endsWith('/chat')) {
      const payload = route.request().postDataJSON()
      adviceRequests.push(payload)
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          crisis: false,
          reply: 'Сделай выбранную прогулку самым коротким первым шагом после обеда.',
          proposals: [],
          memoryNote: null,
          memoryUpdates: [],
        }),
      })
      return
    }
    await route.fulfill({ status: 204, body: '' })
  })
  await page.route('**/api/collections/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/auth-refresh')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'ui-regression-token',
          record: { id: 'ui-regression-user', email: 'ui@example.test' },
        }),
      })
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    })
  })
  await page.route('**/api/batch', async (route) => {
    const payload = route.request().postDataJSON()
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify((payload?.requests ?? []).map(() => ({ status: 200 }))),
    })
  })

  await page.evaluate(() => {
    localStorage.setItem(
      'stride:sync-session',
      JSON.stringify({ token: 'ui-regression-token', userId: 'ui-regression-user', email: 'ui@example.test' }),
    )
    localStorage.setItem(
      'stride:coach-settings',
      JSON.stringify({
        enabled: true,
        push: false,
        tone: 'direct',
        consent_at: '2026-11-22T12:00:00.000Z',
        pacing: null,
        pacing_at: null,
      }),
    )
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await waitForScreen(page, baseUrl, '/today')

  const habitTile = page.getByRole('button', { name: new RegExp(`^${longHabitTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })
  await holdTile(page, habitTile)
  const preview = page.getByRole('dialog', { name: longHabitTitle })
  await preview.waitFor({ state: 'visible', timeout: 5_000 })
  const generatedAdvice = 'Сделай выбранную прогулку самым коротким первым шагом после обеда.'
  await preview.getByText(generatedAdvice, { exact: true }).waitFor({ state: 'visible', timeout: 10_000 })
  assert.equal(
    await preview.getByText('Персональный совет DeepSeek', { exact: true }).isVisible(),
    true,
    'The generated advice should be clearly identified as coming from DeepSeek.',
  )

  assert.equal(adviceRequests.length, 1, 'Holding a tile should request one generated advice response.')
  const payload = adviceRequests[0]
  assert.equal(payload.history.length, 0, 'Tile advice should not include the chat transcript.')
  assert.equal(payload.thoughtContext, undefined, 'Tile advice must not send a private thought record.')
  assert.equal(payload.snapshot.v, 2, 'The request should include the compact coach snapshot.')
  assert.ok(payload.snapshot.habits.length > 0, 'The model should receive habit progress context.')
  assert.ok(payload.snapshot.tasks.length > 0, 'The model should receive task context.')
  assert.ok(payload.snapshot.goals.length > 0, 'The model should receive goal context.')
  assert.equal('thoughts' in payload.snapshot, false, 'The snapshot must not include raw recovery diary entries.')

  const audit = await auditLayout(page, '[role="dialog"]', 'generated long-press tile advice')
  report.scenarios.push(audit)
  report.scenarios.push({
    label: 'Long-press requests one DeepSeek advice with structured plan context and no diary text',
    errors: [],
    checkedTextFragments: 1,
    checkedControls: 1,
  })
  await page.keyboard.press('Escape')
  await preview.waitFor({ state: 'hidden', timeout: 5_000 })
  console.log('Passed generated DeepSeek tile advice with privacy-safe context')

  await page.getByRole('button', { name: 'Открыть чат с Наставником' }).first().click()
  const chatDialog = page.getByRole('dialog', { name: 'Наставник' })
  await chatDialog.waitFor({ state: 'visible', timeout: 5_000 })
  // Стартовые подсказки заполняют редактируемый черновик без автоотправки и не затирают свой текст.
  const planStarter = chatDialog.getByRole('button', { name: 'Спланировать день', exact: true })
  const thoughtStarter = chatDialog.getByRole('button', { name: 'Разобрать мысль', exact: true })
  await planStarter.click()
  const composer = chatDialog.locator('textarea')
  assert.match(await composer.inputValue(), /^Помоги выбрать главное на сегодня/, 'Starter chip should populate editable draft.')
  assert.equal(await planStarter.getAttribute('aria-pressed'), 'true', 'Active starter should report aria-pressed.')
  assert.equal(adviceRequests.length, 1, 'Clicking a starter chip must not send a network request.')
  await thoughtStarter.click()
  assert.match(await composer.inputValue(), /^Хочу разобраться в одной мысли/, 'Switching starter should replace an untouched starter draft.')
  assert.equal(adviceRequests.length, 1, 'Switching starter chips must not send a network request.')
  await composer.fill('Составь реалистичный план на сегодня из моих задач и привычек')
  assert.equal(await planStarter.isDisabled(), true, 'Custom draft text should protect against accidental starter overwrite.')
  await chatDialog.getByRole('button', { name: 'Отправить', exact: true }).click()
  await chatDialog.getByText(/Составь реалистичный план на сегодня/).waitFor({ state: 'visible', timeout: 5_000 })
  await chatDialog
    .getByText('Сделай выбранную прогулку самым коротким первым шагом после обеда.', { exact: true })
    .waitFor({ state: 'visible', timeout: 10_000 })
  assert.equal(adviceRequests.length, 2, 'A chat message should submit exactly one chat request.')
  assert.match(adviceRequests[1].message, /^Составь реалистичный план на сегодня/)
  assert.ok(adviceRequests[1].snapshot.tasks.length > 0, 'The plan request should include existing tasks.')
  assert.ok(adviceRequests[1].snapshot.habits.length > 0, 'The plan request should include habit context.')
  report.scenarios.push({
    label: 'Chat message is sent with task and habit context',
    errors: [],
    checkedTextFragments: 1,
    checkedControls: 1,
  })
  console.log('Passed chat message with structured context')

  await page.goto(`${baseUrl}/recovery`, { waitUntil: 'domcontentloaded' })
  await waitForScreen(page, baseUrl, '/recovery')
  await openTrainers(page)
  const motivationTile = page.getByRole('button', { name: /^Мотивация к изменениям\./ })
  await motivationTile.click()
  const motivationDialog = page.getByRole('dialog', { name: 'Мотивация и выбор' })
  await motivationDialog.getByRole('button', { name: 'Начать разбор' }).click()
  await motivationDialog.getByLabel('Что ты хотел бы изменить сейчас?').fill('Не запускать игру ночью')
  await motivationDialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  for (let skipped = 0; skipped < 6; skipped++) {
    await motivationDialog.getByRole('button', { name: 'Пропустить', exact: true }).click()
  }
  await motivationDialog.getByRole('button', { name: 'Сохранить разбор' }).click()
  await motivationDialog.getByText('Разбор сохранён', { exact: true }).waitFor({ state: 'visible' })
  assert.equal(adviceRequests.length, 2, 'Saving an MI session must not contact the AI before the explicit handoff.')
  await motivationDialog.getByRole('button', { name: 'Отправить эту сессию Наставнику' }).click()
  const motivationChat = page.getByRole('dialog', { name: 'Наставник' })
  await motivationChat.getByText(/Не запускать игру ночью/).first().waitFor({ state: 'visible', timeout: 10_000 })
  // Такой же ответ уже есть в беседе, поэтому ждём сам запрос, а не текст ответа.
  for (let attempt = 0; attempt < 50 && adviceRequests.length < 3; attempt += 1) await page.waitForTimeout(200)
  assert.equal(adviceRequests.length, 3, 'The explicit MI handoff should make exactly one Coach chat request.')
  assert.match(adviceRequests[2].message, /^\[МИ-сессия/)
  assert.match(adviceRequests[2].message, /Не запускать игру ночью/)
  assert.equal(adviceRequests[2].thoughtContext, undefined, 'The MI handoff must not attach raw diary entries.')
  assert.equal('thoughts' in adviceRequests[2].snapshot, false, 'The Coach snapshot must not contain raw recovery diary records.')
  report.scenarios.push({
    label: 'Motivational interview sends only after explicit Coach handoff',
    errors: [],
    checkedTextFragments: 1,
    checkedControls: 1,
  })
  console.log('Passed explicit motivational interview handoff to Coach')
}

/** «Дневник»: запись, правка, поиск, удаление и передача в чат — с подставным сервером, без реальных данных. */
async function verifyJournalFlow(page, baseUrl, report) {
  const day = await page.evaluate(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })
  const seeded = {
    id: 'ui-journal-seeded', date: day, time: '09:15', title: '',
    body: `Утром вышел пройтись и вернулся спокойнее.\n${'Записал, что помогло и что хочется повторить завтра. '.repeat(6)}`,
    mood: 4, energy: 3, stress: 2, tags: ['итоги дня', 'образовательная мастерская'], syncedAt: 1,
  }
  let entries = [seeded]
  const saves = []
  const handler = async (route) => {
    const request = route.request()
    const reply = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (request.method() === 'POST') {
      const { context: dayContext, ...payload } = request.postDataJSON()
      saves.push({ payload, dayContext })
      const entry = { ...payload, syncedAt: null }
      entries = [entry, ...entries.filter((item) => item.id !== entry.id)]
      return reply({ entry, synced: false, syncError: null })
    }
    if (request.method() === 'DELETE') {
      const id = new URL(request.url()).searchParams.get('id')
      entries = entries.filter((item) => item.id !== id)
      return reply({ ok: true })
    }
    return reply({ entries })
  }
  // Весь /api закрыт заглушкой: поддельный вход не должен дойти до настоящего сервера.
  const apiStub = async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth-refresh')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'ui-regression-token', record: { id: 'ui-regression-user', email: 'ui@example.test' } }),
      })
    }
    if (path.endsWith('/api/batch')) {
      const payload = route.request().postDataJSON()
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify((payload?.requests ?? []).map(() => ({ status: 200 }))),
      })
    }
    if (path.includes('/api/collections/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) })
    }
    return route.fulfill({ status: 204, body: '' })
  }
  await page.route('**/api/**', apiStub)
  await page.route('**/api/telegram/coach/journal**', handler)
  await page.evaluate(() => localStorage.setItem(
    'stride:sync-session',
    JSON.stringify({ token: 'ui-regression-token', userId: 'ui-regression-user', email: 'ui@example.test' }),
  ))

  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme })
    for (const textScale of ['standard', 'large']) {
      await waitForScreen(page, baseUrl, '/journal')
      await page.getByText('Утром вышел пройтись и вернулся спокойнее.', { exact: true }).waitFor({ state: 'visible' })
      if (textScale === 'large') await page.addStyleTag({ content: textScaleCss })
      await page.waitForTimeout(350)
      const shots = process.env.STRIDE_UI_SHOTS
      if (shots) await page.screenshot({ path: join(shots, `journal-${theme}-${textScale}.png`) })
      report.scenarios.push(await auditLayout(page, '.overflow-y-auto', `/journal, ${theme}, ${textScale} text`))
      for (const word of ['Тяжело', 'Так себе', 'Норм', 'Хорошо', 'Отлично']) {
        assert.equal(await page.getByRole('button', { name: word, exact: true }).isVisible(), true, `Mood option "${word}" must remain visible (${theme}, ${textScale}).`)
      }
      report.scenarios.push(await auditLayout(page, 'nav', `tab bar, ${theme}, ${textScale} text`))
      await page.getByRole('button', { name: 'Обсудить с наставником' }).first().scrollIntoViewIfNeeded()
      await page.waitForTimeout(150)
      if (shots) await page.screenshot({ path: join(shots, `journal-feed-${theme}-${textScale}.png`) })
      report.scenarios.push(await auditLayout(page, '.overflow-y-auto', `/journal feed, ${theme}, ${textScale} text`))

      await page.getByRole('button', { name: 'Новая запись' }).first().click()
      const sheet = page.getByRole('dialog', { name: 'Новая запись' })
      await sheet.waitFor({ state: 'visible' })
      await page.waitForTimeout(250)
      if (shots) await page.screenshot({ path: join(shots, `journal-form-${theme}-${textScale}.png`) })
      report.scenarios.push(await auditLayout(page, '[role="dialog"]', `journal form, ${theme}, ${textScale} text`))
      await sheet.getByRole('button', { name: 'Энергия, стресс, теги и дата' }).click()
      await sheet.getByLabel('Дата записи').scrollIntoViewIfNeeded()
      await page.waitForTimeout(150)
      if (shots) await page.screenshot({ path: join(shots, `journal-details-${theme}-${textScale}.png`) })
      report.scenarios.push(await auditLayout(page, '[role="dialog"]', `journal form details, ${theme}, ${textScale} text`))
      await page.keyboard.press('Escape')
      await sheet.waitFor({ state: 'hidden' })
      console.log(`Passed /journal, ${theme}, ${textScale} text`)
    }
  }
  await page.emulateMedia({ colorScheme: 'light' })
  await waitForScreen(page, baseUrl, '/journal')

  // Заготовка → своя запись: тег, настроение и свежая карточка в ленте.
  await page.getByRole('button', { name: 'Другие шаблоны', exact: true }).click()
  await page.getByRole('button', { name: /^Итоги дня\. / }).click()
  const form = page.getByRole('dialog', { name: 'Новая запись' })
  const text = form.getByLabel('Текст записи')
  assert.match(await text.inputValue(), /^Что получилось: /, 'The template should prefill its questions.')
  await form.getByRole('button', { name: 'Благодарность', exact: true }).click()
  assert.match(await text.inputValue(), /^Я благодарен за:/, 'An untouched template should be replaced by another one.')
  await text.fill('Проверочная запись')
  await form.getByRole('button', { name: 'Хорошо', exact: true }).click()
  await form.getByRole('button', { name: 'Сохранить запись' }).click()
  await form.waitFor({ state: 'hidden' })
  await page.getByRole('heading', { name: 'Проверочная запись' }).waitFor({ state: 'visible' })
  assert.equal(saves.length, 1, 'Saving should send exactly one request.')
  assert.deepEqual(saves[0].payload.tags, ['благодарность'], 'Switching templates should replace the template tag.')
  assert.equal(saves[0].payload.mood, 4)
  assert.equal(typeof saves[0].dayContext.openTasksToday, 'number')

  // Правка обновляет ту же запись.
  const card = page.locator('.surface').filter({ has: page.getByRole('heading', { name: 'Проверочная запись' }) })
  await card.getByRole('button', { name: 'Редактировать' }).click()
  const edit = page.getByRole('dialog', { name: 'Редактировать запись' })
  await edit.getByLabel('Заголовок').fill('Исправленная запись')
  await edit.getByRole('button', { name: 'Сохранить изменения' }).click()
  await edit.waitFor({ state: 'hidden' })
  assert.equal(saves[1].payload.id, saves[0].payload.id, 'Editing must keep the entry id.')

  // Поиск и удаление.
  await page.getByRole('button', { name: 'Поиск' }).click()
  await page.getByRole('searchbox').fill('исправленная')
  await page.getByRole('heading', { name: 'Исправленная запись' }).waitFor({ state: 'visible' })
  assert.equal(await page.getByRole('button', { name: 'Удалить' }).count(), 1, 'Search should hide other entries.')
  await page.getByRole('button', { name: 'Удалить' }).click()
  await page.getByRole('dialog', { name: 'Удалить запись?' }).getByRole('button', { name: 'Удалить' }).click()
  await page.getByText('Ничего не нашлось', { exact: true }).waitFor({ state: 'visible' })
  assert.equal(entries.length, 1, 'Only the selected entry should be deleted.')

  // Запись уходит в чат только по явной кнопке.
  await page.getByRole('button', { name: 'Закрыть' }).first().click()
  await page.getByRole('button', { name: 'Обсудить с наставником' }).click()
  await page.waitForURL(/\/chat(?:$|[?#])/, { timeout: 5_000 })
  const prompt = await page.evaluate(() => window.history.state?.usr?.prompt)
  assert.match(prompt, /^Разберём мою запись из дневника от /)

  await page.evaluate(() => localStorage.removeItem('stride:journal-cache'))
  await waitForScreen(page, baseUrl, '/today')
  await page.unroute('**/api/telegram/coach/journal**', handler)
  await page.unroute('**/api/**', apiStub)
  report.scenarios.push({ label: 'Journal entry is created, edited, found, deleted and discussed', errors: [], checkedTextFragments: 1, checkedControls: 1 })
  console.log('Passed journal create, edit, search, delete and discuss flow')
}

async function run() {
  const port = await freePort()
  const baseUrl = `http://127.0.0.1:${port}`
  console.log(`Starting isolated UI test server on port ${port}…`)
  let output = ''
  const server = spawn('bun', [
    join(projectRoot, 'node_modules/vite/bin/vite.js'),
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
  ], {
    cwd: projectRoot,
    env: { ...process.env, BROWSER: 'none' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.setEncoding('utf8').on('data', (chunk) => {
    output += chunk
    process.stdout.write(chunk)
  })
  server.stderr.setEncoding('utf8').on('data', (chunk) => {
    output += chunk
    process.stderr.write(chunk)
  })

  let browser
  let context
  const report = {
    viewport: { width: 375, height: 844 },
    scenarios: [],
    syntheticDataOnly: true,
    screenshots: [],
  }
  try {
    await waitForServer(baseUrl, server, () => output)
    console.log('UI test server is ready; starting Chromium…')
    browser = await chromium.launch({
      executablePath: findChromium(),
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    })
    context = await browser.newContext({
      viewport: { width: 375, height: 844 },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    })
    await stubAccount(context)
    const page = await context.newPage()
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    await verifyAuthGate(page, baseUrl, report)
    console.log('Application initialized; inserting synthetic records…')
    await seedSyntheticData(page)

    if (process.env.STRIDE_UI_PLAN_ONLY === '1') {
      await verifyPlanSections(page, baseUrl, report)
      await verifyActionFlows(page, baseUrl, report)
      await verifyCreatorFlows(page, baseUrl, report)
    } else if (process.env.STRIDE_UI_JOURNAL_ONLY === '1') {
      await verifyJournalFlow(page, baseUrl, report)
    } else if (process.env.STRIDE_UI_RECOVERY_ONLY === '1') {
      await verifyRecoveryFlows(page, baseUrl, report)
    } else if (process.env.STRIDE_UI_MOTIVATION_AI_ONLY === '1') {
      await verifyDeepSeekTileAdvice(page, baseUrl, report)
    } else {
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme })
      for (const textScale of ['standard', 'large']) {
        for (const screen of ['today', 'path', 'plan', 'progress', 'profile']) {
          await page.goto(`${baseUrl}/${screen}`, { waitUntil: 'domcontentloaded' })
          await page.locator('.overflow-y-auto').first().waitFor({ state: 'visible' })
          await page.locator('.splash').waitFor({ state: 'detached' })
          await page.evaluate(() => document.fonts.ready)
          if (textScale === 'large') await page.addStyleTag({ content: textScaleCss })
          await page.waitForTimeout(350)

          const actualTheme = await page.evaluate(() => document.documentElement.dataset.theme)
          assert.equal(actualTheme, theme, `Expected ${theme} theme on /${screen}, received ${actualTheme}`)
          const audit = await auditLayout(page, '.overflow-y-auto', `/${screen}, ${theme}, ${textScale} text`)
          report.scenarios.push(audit)
          console.log(`Passed ${audit.label}`)

          if (screen === 'path') {
            assert(await page.getByText(longGoalTitle, { exact: true }).count(), 'Long synthetic goal title is missing from the Path screen.')
            const dialog = await openGoalSheet(page)
            const sheetAudit = await auditLayout(page, '[role="dialog"]', `goal sheet, ${theme}, ${textScale} text`)
            report.scenarios.push(sheetAudit)
            console.log(`Passed ${sheetAudit.label}`)
            assert.equal(await dialog.locator('input').first().inputValue(), longGoalTitle, 'The long goal title is missing from the edit sheet.')
            await page.keyboard.press('Escape')
            await dialog.waitFor({ state: 'hidden' })
          } else if (screen === 'plan') {
            assert(await page.getByText(longTaskTitle, { exact: true }).count(), 'Long synthetic task title is missing from the Plan screen.')
            await page.getByText(longTaskTitle, { exact: true }).first().scrollIntoViewIfNeeded()
            await page.waitForTimeout(100)
            const taskAudit = await auditLayout(page, '.overflow-y-auto', `task row, ${theme}, ${textScale} text`)
            report.scenarios.push(taskAudit)
            console.log(`Passed ${taskAudit.label}`)
            assert.equal(await page.getByText('Восстановление', { exact: true }).count(), 0, 'The recovery hub should not compete with Plan tasks.')
          } else if (screen === 'today') {
            assert(await page.getByText('Короткая прогулка', { exact: true }).count(), 'The synthetic habit is missing from Today.')
            assert.equal(await page.getByRole('button', { name: /^Открыть совет дня/ }).count(), 1, 'Today should offer the tip of the day.')
            const shots = process.env.STRIDE_UI_SHOTS
            if (shots) await page.screenshot({ path: join(shots, `today-${theme}-${textScale}.png`) })
            const sosButton = page.getByRole('button', { name: 'Открыть упражнение SOS' })
            assert.equal(await sosButton.count(), 1, 'Today should expose a direct SOS shortcut.')
            await sosButton.click()
            await page.waitForURL(/\/sos(?:$|[?#])/, { timeout: 5_000 })
            await page.getByText('Назови импульс', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 })
            await page.goBack()
            await page.waitForURL(/\/today(?:$|[?#])/, { timeout: 5_000 })
          } else if (screen === 'progress') {
            const headings = await page.locator('.overflow-y-auto h2').allTextContents()
            const weekIndex = headings.indexOf('Итоги недели')
            const heatIndex = headings.indexOf('Год привычек')
            const awardsIndex = headings.indexOf('Достижения')
            const insightsIndex = headings.indexOf('Наблюдения')
            const recordsIndex = headings.indexOf('Рекорды')
            assert(weekIndex >= 0 && heatIndex > weekIndex && awardsIndex > heatIndex && recordsIndex > awardsIndex, 'Progress sections should follow weekly summary, activity, achievements, then secondary records.')
            assert(insightsIndex === -1 || insightsIndex > awardsIndex, 'Progress observations should stay after the primary overview.')

            const heatToggle = page.getByRole('button', { name: 'Весь год' })
            await heatToggle.click()
            assert.equal(await page.getByRole('button', { name: '12 недель' }).getAttribute('aria-pressed'), 'true', 'The activity map should switch to the full year.')
            if (theme === 'light' && textScale === 'standard') {
              const prevDay = page.getByRole('button', { name: 'Предыдущий день', exact: true })
              const nextDay = page.getByRole('button', { name: 'Следующий день', exact: true })
              assert.equal(await nextDay.isDisabled(), true, 'Future date next-day button must be disabled on today.')
              await prevDay.click()
              assert.equal(await nextDay.isDisabled(), false, 'Next-day button should become enabled after stepping back.')
              await nextDay.click()
              assert.equal(await nextDay.isDisabled(), true, 'Returning to today should disable next-day again.')
            }

            const insightsToggle = page.getByRole('button', { name: 'Показать наблюдения' })
            if (await insightsToggle.count()) {
              assert.equal(await insightsToggle.getAttribute('aria-expanded'), 'false', 'Secondary observations should start collapsed.')
              await insightsToggle.click()
              assert.equal(await page.getByRole('button', { name: 'Скрыть наблюдения' }).getAttribute('aria-expanded'), 'true', 'Observations should expand on demand.')
            }

            const recordsToggle = page.getByRole('button', { name: 'Показать рекорды' })
            assert.equal(await recordsToggle.getAttribute('aria-expanded'), 'false', 'Personal records should start collapsed.')
            await recordsToggle.click()
            assert.equal(await page.getByText('Лучшая серия', { exact: true }).first().isVisible(), true, 'Personal records should remain accessible.')

            const lockedToggle = page.getByRole('button', { name: /^Ещё \d+/ })
            if (await lockedToggle.count()) {
              await lockedToggle.click()
              assert.equal(await page.getByRole('button', { name: 'Скрыть', exact: true }).getAttribute('aria-expanded'), 'true', 'Locked achievements should expand on demand.')
            }
            const detailsAudit = await auditLayout(page, '.overflow-y-auto', `progress expanded details, ${theme}, ${textScale} text`)
            report.scenarios.push(detailsAudit)
            console.log(`Passed ${detailsAudit.label}`)
          } else {
            const shots = process.env.STRIDE_UI_SHOTS
            if (shots) await page.screenshot({ path: join(shots, `profile-${theme}-${textScale}.png`) })
            const recoveryButton = page.locator('.overflow-y-auto').getByRole('button', { name: /^Опора/ }).first()
            assert.equal(await recoveryButton.count(), 1, 'Profile should retain the recovery hub entry.')
            await recoveryButton.click()
            await page.waitForURL(/\/recovery(?:$|[?#])/, { timeout: 5_000 })
            await page.getByRole('button', { name: /^SOS · Серфинг тяги/ }).waitFor({ state: 'visible', timeout: 10_000 })
            if (shots) await page.screenshot({ path: join(shots, `recovery-${theme}-${textScale}.png`) })
            const defaultRecoveryAudit = await auditLayout(page, '.overflow-y-auto', `/recovery, ${theme}, ${textScale} text`)
            report.scenarios.push(defaultRecoveryAudit)
            console.log(`Passed ${defaultRecoveryAudit.label}`)
            assert.equal(await page.getByText('Твой шаг из прошлой записи', { exact: true }).first().isVisible(), true, 'The suggestion title should come from a saved review.')
            await page.goBack()
            await page.waitForURL(/\/profile(?:$|[?#])/, { timeout: 5_000 })
          }
        }
      }
    }

    await verifyPlanSections(page, baseUrl, report)
    await verifyLongPressPreviews(page, baseUrl, report)
    await verifyActionFlows(page, baseUrl, report)
    await verifyCreatorFlows(page, baseUrl, report)
    await verifyRecoveryFlows(page, baseUrl, report)
    await verifyJournalFlow(page, baseUrl, report)
    await verifyCoachChatFlow(page, baseUrl, report)
    await verifyDeepSeekTileAdvice(page, baseUrl, report)
    await verifyOverdueTaskFlow(page, baseUrl, report)
    await verifyDetector(page, report)
    }
    assert.deepEqual(pageErrors, [], `Browser runtime errors:\n${pageErrors.join('\n')}`)
    report.result = 'passed'
  } catch (error) {
    report.result = 'failed'
    report.error = error instanceof Error ? error.stack ?? error.message : String(error)
    if (context) {
      try {
        const pages = context.pages()
        if (pages.length > 0) {
          const screenshotPath = join(artifactDir, 'failure.png')
          await pages[0].screenshot({ path: screenshotPath, fullPage: true })
          report.screenshots.push(screenshotPath)
        }
      } catch {
        // Keep the original failure if the browser has already shut down.
      }
    }
    throw error
  } finally {
    report.serverOutput = output
    writeFileSync(serverLogPath, output)
    writeFileSync(reportPath, JSON.stringify(report, null, 2))
    await context?.close().catch(() => {})
    await browser?.close().catch(() => {})
    if (server.exitCode === null) {
      server.kill('SIGTERM')
      await Promise.race([new Promise((resolveExit) => server.once('exit', resolveExit)), delay(3000)])
      if (server.exitCode === null) server.kill('SIGKILL')
    }
    if (report.result === 'passed') {
      console.log(`UI layout regression passed: ${report.scenarios.length} checks at 375×844.`)
      console.log(`Run artifacts: ${artifactDir}`)
    } else {
      console.error(`UI layout regression report: ${reportPath}`)
    }
  }
}

await run()
