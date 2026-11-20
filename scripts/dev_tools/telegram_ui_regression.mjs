/**
 * Telegram notification UI regression (Profile → Settings → Telegram) at 375×844.
 *
 * Usage:  BASE_URL=http://127.0.0.1:5000 bun scripts/dev_tools/telegram_ui_regression.mjs
 *
 * Safety rails (fail closed):
 * - BASE_URL must be an explicit loopback origin; anything else aborts before a browser starts.
 * - Every /api/** request is answered ONLY by the in-script mock (synthetic PocketBase + Telegram
 *   contracts). Unknown /api routes are aborted and fail the run.
 * - Any non-origin request (including t.me) is aborted and fails the run. The bot link is never clicked.
 * - Service workers are blocked. Popups and JS dialogs fail the run.
 * - Fixtures are synthetic (example.invalid, fake tokens). Nothing is written to the app server or DB;
 *   no app test backdoor is used. All state lives in this script and in the browser profile.
 *
 * Artifacts: generated-artifacts/telegram-ui/ (report.json, steps.log, requests.json, *.png).
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const projectRoot = resolve(import.meta.dirname, '../..')
const outDir = join(projectRoot, 'generated-artifacts', 'telegram-ui')
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]'])
const VIEWPORT = { width: 375, height: 844 }

// Synthetic accounts: distinct IDs, tokens, and example.invalid emails.
const ACCOUNTS = {
  A: { id: 'synthaaaa0000001', email: 'user-a@example.invalid', password: 'SynthPass-A-1111', token: 'synthetic-token-A-aaaaaaaaaaaaaaaa' },
  B: { id: 'synthbbbb0000002', email: 'user-b@example.invalid', password: 'SynthPass-B-2222', token: 'synthetic-token-B-bbbbbbbbbbbbbbbb' },
}
const DEFAULT_SETTINGS = { habits: true, tasks: true, daily: true, dailyTime: '08:00', timezone: 'UTC' }
const LINK_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'
const LINK_RE = /^https:\/\/t\.me\/stride_test_bot\?start=[A-Za-z0-9_-]{32}$/

function assertLoopbackBaseUrl(raw) {
  const url = new URL(raw)
  if (!['http:', 'https:'].includes(url.protocol) || !LOOPBACK_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing BASE_URL ${raw}: only an explicit local loopback origin is allowed (fail closed).`)
  }
  return url.origin
}

function findChromium() {
  const candidates = [process.env.CHROMIUM_PATH, '/repl/tools/bin/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].filter(Boolean)
  const executable = candidates.find((candidate) => existsSync(candidate))
  assert(executable, 'Chromium not found. Set CHROMIUM_PATH to a Chromium executable.')
  return executable
}

function freshTelegram() {
  return { initialized: false, chat: null, state: 'unlinked', settings: { ...DEFAULT_SETTINGS }, error: null, challenge: null, expires: 0 }
}

/** Per-run mock state. Bot /start is simulated by mutating `tg[key]` only. */
function createMock() {
  return {
    tg: { A: freshTelegram(), B: freshTelegram() },
    requests: [],
    unknown: [],
    externalBlocked: [],
    injected: [],
    holds: [],
    statusFailures: 0,
    shortExpiry: false,
    holdStatusFor: null,
    testSent: 0,
  }
}

const mock = createMock()
const keyOf = (token) => Object.keys(ACCOUNTS).find((key) => ACCOUNTS[key].token === token) ?? null
const statusOf = (t) => ({
  configured: true,
  initialized: t.initialized,
  connected: Boolean(t.chat) && t.state === 'linked',
  state: t.state,
  settings: { ...t.settings },
  error: t.error,
})
const redact = (body) => (body && typeof body === 'object' && 'password' in body ? { ...body, password: '[redacted]' } : body)

function fulfillJson(route, status, body) {
  return route.fulfill({ status, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify(body) })
}

/** Fail-closed router: only mocked endpoints are answered; everything else is aborted and recorded. */
async function installRoutes(context, origin) {
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin) {
      mock.externalBlocked.push(request.url())
      return route.abort('blockedbyclient')
    }
    if (!url.pathname.startsWith('/api/')) return route.continue()

    const raw = request.postData()
    let body = null
    try { body = raw ? JSON.parse(raw) : null } catch { body = raw }
    const auth = request.headers().authorization ?? null
    const key = keyOf(auth)
    const record = { t: Date.now(), method: request.method(), path: url.pathname + url.search, auth, key, body: redact(body) }
    mock.requests.push(record)
    const path = url.pathname
    const method = request.method()

    if (method === 'POST' && path === '/api/collections/users/auth-with-password') {
      const account = Object.values(ACCOUNTS).find((a) => a.email === body?.identity && a.password === body?.password)
      if (!account) return fulfillJson(route, 400, { code: 400, message: 'Failed to authenticate.', data: {} })
      return fulfillJson(route, 200, { token: account.token, record: { id: account.id, email: account.email, collectionId: 'users', collectionName: 'users' } })
    }
    if (method === 'POST' && path === '/api/collections/users/auth-refresh') {
      if (!key) return fulfillJson(route, 401, { code: 401, message: 'The request requires valid record authorization token.' })
      return fulfillJson(route, 200, { token: ACCOUNTS[key].token, record: { id: ACCOUNTS[key].id, email: ACCOUNTS[key].email, collectionId: 'users' } })
    }
    if (method === 'GET' && path === '/api/collections/stride_records/records') {
      if (!key) return fulfillJson(route, 401, { code: 401, message: 'unauthorized' })
      return fulfillJson(route, 200, { page: 1, perPage: 200, totalItems: 0, totalPages: 0, items: [] })
    }
    if (method === 'POST' && path === '/api/batch') {
      if (!key) return fulfillJson(route, 401, { code: 401, message: 'unauthorized' })
      return fulfillJson(route, 200, (Array.isArray(body?.requests) ? body.requests : []).map(() => ({ status: 200, body: {} })))
    }
    if (path.startsWith('/api/telegram/')) {
      if (!key) return fulfillJson(route, 401, { error: 'auth-required' })
      const t = mock.tg[key]
      const action = path.slice('/api/telegram/'.length)
      if (action === 'status' && method === 'GET') {
        if (mock.statusFailures > 0) {
          mock.statusFailures -= 1
          mock.injected.push(`503 GET ${path}`)
          return fulfillJson(route, 503, { error: 'server-unavailable' })
        }
        if (mock.holdStatusFor === key) {
          // Hold this response (snapshot taken now) and deliver it later via hold.release().
          mock.holdStatusFor = null
          const snapshot = statusOf(t)
          record.held = true
          mock.holds.push({ key, at: Date.now(), release: () => fulfillJson(route, 200, snapshot) })
          return
        }
        return fulfillJson(route, 200, statusOf(t))
      }
      if (action === 'link' && method === 'POST') {
        if (t.state === 'linked' && t.chat) return fulfillJson(route, 409, { error: 'already-connected' })
        let challenge = ''
        for (let i = 0; i < 32; i += 1) challenge += LINK_ALPHABET[Math.floor(Math.random() * LINK_ALPHABET.length)]
        t.initialized = true
        t.settings = { ...body }
        t.challenge = challenge
        t.expires = Date.now() + (mock.shortExpiry ? 4000 : 600_000)
        record.responseExpires = t.expires
        return fulfillJson(route, 200, { ...statusOf(t), link: `https://t.me/stride_test_bot?start=${challenge}`, expires: t.expires })
      }
      if (action === 'settings' && method === 'PUT') {
        t.settings = { ...body }
        t.initialized = true
        return fulfillJson(route, 200, statusOf(t))
      }
      if (action === 'test' && method === 'POST') {
        if (!(t.chat && t.state === 'linked')) return fulfillJson(route, 409, { error: 'not-connected' })
        mock.testSent += 1
        return fulfillJson(route, 200, { ok: true })
      }
      if (action === 'connection' && method === 'DELETE') {
        Object.assign(t, freshTelegram())
        return fulfillJson(route, 200, statusOf(t))
      }
      return fulfillJson(route, 405, { error: 'method-not-allowed' })
    }

    mock.unknown.push(`${method} ${path}`)
    return route.abort('failed')
  })
}

async function until(predicate, timeoutMs = 10_000, label = 'condition') {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (await predicate()) return
    await delay(100)
  }
  throw new Error(`Timed out waiting for ${label}`)
}

async function run() {
  const origin = assertLoopbackBaseUrl(process.env.BASE_URL ?? 'http://127.0.0.1:5000')
  mkdirSync(outDir, { recursive: true })
  rmSync(join(outDir, 'failure.png'), { force: true })

  const report = {
    startedAt: new Date().toISOString(),
    baseUrl: origin,
    viewport: `${VIEWPORT.width}x${VIEWPORT.height}`,
    accounts: { A: ACCOUNTS.A.email, B: ACCOUNTS.B.email },
    steps: [],
    observations: {},
    result: 'running',
  }
  const logLines = []
  const consoleErrors = []
  const pageErrors = []
  const responses = []
  const dialogs = []
  const popups = []
  let browser
  let context
  let page
  let shotNo = 0

  const step = (name, detail) => {
    const line = `${new Date().toISOString()} ✔ ${name}${detail === undefined ? '' : ' ' + JSON.stringify(detail)}`
    report.steps.push({ name, detail })
    logLines.push(line)
    console.log(line)
  }
  const shot = (name) => page.screenshot({ path: join(outDir, `${String(++shotNo).padStart(2, '0')}-${name}.png`) })
  const sheet = () => page.getByRole('dialog', { name: 'Настройки' })
  const tgFieldset = () => sheet().locator('fieldset').filter({ has: page.getByRole('textbox', { name: 'Часовой пояс' }) })
  const linkAnchor = () => sheet().getByRole('link', { name: 'Открыть бота' })
  const telegramSince = (from) => mock.requests.slice(from).filter((r) => r.path.startsWith('/api/telegram/'))
  const tgLabel = (r) => `${r.method} ${r.path.replace(/\?.*/, '')} ${r.key}`

  /** Layout audit at 375×844: no horizontal overflow; every visible control reachable by scrolling. */
  async function layoutCheck(label) {
    const widths = await page.evaluate(() => {
      const sheetEl = [...document.querySelectorAll('[role="dialog"]')].find((d) => d.getAttribute('aria-label') === 'Настройки')
      return {
        doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth],
        sheet: sheetEl ? [sheetEl.scrollWidth, sheetEl.clientWidth] : null,
      }
    })
    assert(widths.doc[0] <= widths.doc[1], `${label}: document overflows horizontally ${JSON.stringify(widths.doc)}`)
    assert(!widths.sheet || widths.sheet[0] <= widths.sheet[1], `${label}: settings sheet overflows horizontally ${JSON.stringify(widths.sheet)}`)
    const controls = sheet().locator('button:visible, input:visible, a[href]:visible, [role="switch"]:visible')
    const count = await controls.count()
    const outside = []
    for (let i = 0; i < count; i += 1) {
      const control = controls.nth(i)
      await control.scrollIntoViewIfNeeded()
      const box = await control.boundingBox()
      const name = ((await control.getAttribute('aria-label')) || (await control.innerText().catch(() => '')) || (await control.getAttribute('name')) || 'control').trim().slice(0, 60)
      if (!box || box.x < -0.5 || box.x + box.width > VIEWPORT.width + 0.5 || box.height <= 0) outside.push(`${name} ${JSON.stringify(box)}`)
    }
    assert.deepEqual(outside, [], `${label}: controls not reachable inside the 375px viewport`)
    step(`layout ok: ${label}`, { controlsChecked: count, docWidth: widths.doc[0] })
  }

  try {
    browser = await chromium.launch({ executablePath: findChromium(), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
    context = await browser.newContext({
      baseURL: origin,
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
      timezoneId: 'UTC',
      locale: 'ru-RU',
    })
    await installRoutes(context, origin)
    page = await context.newPage()
    context.on('page', (opened) => {
      if (opened !== page) {
        popups.push(opened.url() || 'about:blank')
        void opened.close().catch(() => {})
      }
    })
    page.setDefaultTimeout(15_000)
    page.setDefaultNavigationTimeout(45_000)
    page.on('pageerror', (error) => pageErrors.push(error.message))
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
    page.on('dialog', (dialog) => { dialogs.push(`${dialog.type()}: ${dialog.message()}`); void dialog.dismiss() })
    page.on('response', (response) => { if (response.status() >= 400) responses.push(`${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`) })

    // 1. Guest: onboarding → guest mode → Profile → Settings. No Telegram API while signed out.
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await page.waitForURL(/\/onboarding/)
    await page.getByRole('button', { name: 'Продолжить как гость' }).click()
    await page.waitForURL(/\/today/)
    await page.getByRole('link', { name: 'Профиль' }).click()
    await page.getByRole('button', { name: 'Настройки', exact: true }).click()
    await sheet().waitFor({ state: 'visible' })
    await sheet().getByText('Войди в аккаунт Stride, чтобы подключить свой Telegram.', { exact: true }).waitFor()
    assert.equal(await tgFieldset().count(), 0, 'Guest must not see Telegram controls.')
    assert.deepEqual(mock.requests.map((r) => r.path), [], 'Guest must not make any /api request.')
    step('guest: signed-out hint shown, zero /api requests', { apiRequests: 0 })
    await shot('guest-signed-out')

    // 2. Real login UI as synthetic account A (inside the settings sheet's account form).
    const mLogin = mock.requests.length
    await sheet().getByRole('textbox', { name: 'Email' }).fill(ACCOUNTS.A.email)
    await sheet().getByRole('textbox', { name: 'Пароль' }).fill(ACCOUNTS.A.password)
    await sheet().getByRole('button', { name: 'Войти', exact: true }).click()
    await sheet().getByText(`Вход выполнен: ${ACCOUNTS.A.email}`).waitFor()
    await sheet().getByText('Telegram не подключён', { exact: true }).waitFor()
    const loginReq = mock.requests.slice(mLogin).find((r) => r.path.endsWith('auth-with-password'))
    assert(loginReq && loginReq.body?.identity === ACCOUNTS.A.email, 'Login must post account A identity.')
    const aStatus = telegramSince(mLogin)
    assert(aStatus.some((r) => r.method === 'GET' && r.path === '/api/telegram/status' && r.key === 'A' && r.auth === ACCOUNTS.A.token), 'Status GET must carry account A token.')
    step('login A via real UI; status fetched with A token', { telegram: aStatus.map(tgLabel) })
    await layoutCheck('signed in, unlinked')
    await shot('a-signed-in-unlinked')

    // 3. Link: POST /api/telegram/link, waiting UI, safe link attributes. Link is never clicked.
    const mLink = mock.requests.length
    const linkClickedAt = Date.now()
    await sheet().getByRole('button', { name: 'Подключить Telegram' }).click()
    await linkAnchor().waitFor()
    const attrs = await linkAnchor().evaluate((a) => ({ href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') }))
    assert.match(attrs.href, LINK_RE, 'Bot link must be https://t.me/stride_test_bot?start=<32 safe chars>.')
    assert.equal(attrs.target, '_blank')
    assert(attrs.rel.includes('noopener') && attrs.rel.includes('noreferrer'), `rel must be noopener noreferrer, got ${attrs.rel}`)
    const linkReq = mock.requests.slice(mLink).find((r) => r.method === 'POST' && r.path === '/api/telegram/link')
    assert(linkReq && linkReq.key === 'A', 'Exactly the link POST must be made with account A.')
    assert.deepEqual(linkReq.body, DEFAULT_SETTINGS, 'Link POST body must be the default settings.')
    const expiresIn = mock.requests.find((r) => r === linkReq)?.responseExpires - linkReq.t
    assert(Math.abs(expiresIn - 600_000) < 15_000, `Link must expire in ~600000 ms, got ${expiresIn}`)
    assert.equal(await tgFieldset().evaluate((f) => f.disabled), true, 'Telegram fieldset must be disabled while waiting.')
    assert.equal(await sheet().getByRole('textbox', { name: 'Часовой пояс' }).isDisabled(), true, 'Timezone must be disabled while waiting.')
    assert.equal(await sheet().getByRole('button', { name: 'Подключить Telegram' }).isDisabled(), true, 'Connect must be disabled while waiting.')
    step('link POST (A, default body), safe href/target/rel, waiting UI disabled; link NOT opened', { href: attrs.href.replace(/start=.*/, 'start=<32 chars>'), target: attrs.target, rel: attrs.rel, expiresInMs: expiresIn, sinceClickMs: Date.now() - linkClickedAt })
    await shot('waiting-link-shown')

    // 4. Waiting: polling continues with the same account A token.
    const mPoll = mock.requests.length
    await delay(3500)
    const polls = telegramSince(mPoll).filter((r) => r.method === 'GET' && r.path === '/api/telegram/status')
    assert(polls.length >= 1 && polls.every((r) => r.key === 'A'), 'Waiting must poll GET /status with account A.')
    assert.equal(await linkAnchor().count(), 1, 'Link must remain while waiting.')
    step('waiting: status polled with A', { polls: polls.length })

    // 5. Simulate bot /start (mock state only) → polling shows linked UI, link removed, controls enabled.
    mock.tg.A.chat = '424242'
    mock.tg.A.state = 'linked'
    mock.tg.A.challenge = null
    await sheet().getByText('Личный чат подключён', { exact: true }).waitFor({ timeout: 10_000 })
    assert.equal(await linkAnchor().count(), 0, 'Link must be removed once linked.')
    assert.equal(await tgFieldset().evaluate((f) => f.disabled), false, 'Controls must be enabled once linked.')
    for (const name of ['Сохранить настройки', 'Отправить проверку', 'Отключить Telegram']) {
      await sheet().getByRole('button', { name, exact: true }).waitFor()
    }
    step('bot /start (mock) → connected UI, link removed, controls enabled')
    await layoutCheck('connected')
    await shot('a-connected')

    // 6. Edit settings and save → exactly one PUT with the edited body.
    const mSave = mock.requests.length
    await sheet().getByRole('switch', { name: 'Задачи со временем' }).click()
    await sheet().getByRole('textbox', { name: 'Время сводки' }).fill('09:30')
    await sheet().getByRole('textbox', { name: 'Часовой пояс' }).fill('Europe/Moscow')
    await sheet().getByRole('button', { name: 'Сохранить настройки', exact: true }).click()
    await sheet().getByText('Настройки сохранены', { exact: true }).waitFor()
    const expectedSettings = { habits: true, tasks: false, daily: true, dailyTime: '09:30', timezone: 'Europe/Moscow' }
    const puts = mock.requests.slice(mSave).filter((r) => r.method === 'PUT' && r.path === '/api/telegram/settings')
    assert.equal(puts.length, 1, 'Save must send exactly one PUT /settings.')
    assert.equal(puts[0].key, 'A')
    assert.deepEqual(puts[0].body, expectedSettings)
    assert.deepEqual(mock.tg.A.settings, expectedSettings)
    step('settings saved: one PUT (A) with edited body', puts[0].body)

    // 7. Reload → settings come back from the mock server.
    const mReload = mock.requests.length
    await page.reload()
    await page.getByRole('button', { name: 'Настройки', exact: true }).click()
    await sheet().getByText('Личный чат подключён', { exact: true }).waitFor()
    assert(telegramSince(mReload).some((r) => r.method === 'GET' && r.path === '/api/telegram/status' && r.key === 'A'), 'Reload must fetch status with A.')
    assert.equal(await sheet().getByRole('switch', { name: 'Задачи со временем' }).getAttribute('aria-checked'), 'false')
    assert.equal(await sheet().getByRole('switch', { name: 'Привычки по расписанию' }).getAttribute('aria-checked'), 'true')
    assert.equal(await sheet().getByRole('textbox', { name: 'Время сводки' }).inputValue(), '09:30')
    assert.equal(await sheet().getByRole('textbox', { name: 'Часовой пояс' }).inputValue(), 'Europe/Moscow')
    step('reload: persisted server settings shown (tasks off, 09:30, Europe/Moscow)')
    await shot('a-reloaded-persisted')

    // 8. Test button → exactly one POST /test and success notice.
    const mTest = mock.requests.length
    const sentBefore = mock.testSent
    await sheet().getByRole('button', { name: 'Отправить проверку', exact: true }).click()
    await sheet().getByText('Проверочное сообщение отправлено', { exact: true }).waitFor()
    await delay(400)
    const tests = mock.requests.slice(mTest).filter((r) => r.path.startsWith('/api/telegram/test'))
    assert.equal(tests.length, 1, 'Test must send exactly one POST /test.')
    assert(tests[0].method === 'POST' && tests[0].key === 'A')
    assert.equal(mock.testSent - sentBefore, 1)
    assert.equal(await sheet().getByRole('alert').count(), 0, 'Test success must show no alert.')
    step('test: exactly one POST /test (A), success notice shown')

    // 9. Disconnect → DELETE clears connected UI.
    const mDel = mock.requests.length
    await sheet().getByRole('button', { name: 'Отключить Telegram', exact: true }).click()
    await sheet().getByText('Telegram не подключён', { exact: true }).waitFor()
    const dels = mock.requests.slice(mDel).filter((r) => r.method === 'DELETE')
    assert.equal(dels.length, 1, 'Disconnect must send exactly one DELETE.')
    assert.equal(dels[0].path, '/api/telegram/connection')
    assert.equal(dels[0].key, 'A')
    assert.equal(await sheet().getByRole('button', { name: 'Отключить Telegram', exact: true }).count(), 0)
    assert.equal(await sheet().getByRole('button', { name: 'Отправить проверку', exact: true }).count(), 0)
    assert.equal(await sheet().getByRole('button', { name: 'Подключить Telegram', exact: true }).count(), 1)
    const noticesAfterDisconnect = await sheet().getByRole('status').allInnerTexts()
    assert(!noticesAfterDisconnect.includes('Настройки сохранены'), 'Disconnect must not claim settings were saved.')
    assert(!noticesAfterDisconnect.includes('Проверочное сообщение отправлено'), 'Disconnect must clear the previous delivery notice.')
    report.observations.noticeAfterDisconnect = noticesAfterDisconnect
    step('disconnect: one DELETE (A), connected UI cleared', { notices: noticesAfterDisconnect })
    await shot('a-disconnected')

    // 10. Expiry: short mock expiry; link disappears and alert shows, no bot start.
    mock.shortExpiry = true
    await sheet().getByRole('button', { name: 'Подключить Telegram', exact: true }).click()
    await linkAnchor().waitFor()
    mock.shortExpiry = false
    await linkAnchor().waitFor({ state: 'detached', timeout: 15_000 })
    await sheet().getByRole('alert').filter({ hasText: 'Ссылка истекла. Создай новую.' }).waitFor()
    assert.equal(await tgFieldset().evaluate((f) => f.disabled), false, 'Controls must re-enable after expiry.')
    assert.equal(mock.tg.A.chat, null, 'Expiry must not link the account.')
    step('expiry: link removed, alert "Ссылка истекла. Создай новую.", controls enabled')
    await shot('a-link-expired')

    // 11. Error (one 503 on refresh) and recovery.
    mock.statusFailures = 1
    await sheet().getByRole('button', { name: 'Проверить подключение', exact: true }).click()
    await sheet().getByRole('alert').filter({ hasText: 'Сервис уведомлений пока недоступен. Его нужно подключить к серверу Stride.' }).waitFor()
    step('error: injected 503 shows server-unavailable alert')
    await sheet().getByRole('button', { name: 'Проверить подключение', exact: true }).click()
    await sheet().getByText('Telegram не подключён', { exact: true }).waitFor()
    await until(async () => (await sheet().getByRole('alert').count()) === 0, 5000, 'alert cleared')
    step('recovery: next successful status clears alert')

    // 12. Link again, bot /start, distinctive settings (07:15 Asia/Tokyo) so A has data B must not see.
    await sheet().getByRole('button', { name: 'Подключить Telegram', exact: true }).click()
    await linkAnchor().waitFor()
    mock.tg.A.chat = '424242'
    mock.tg.A.state = 'linked'
    mock.tg.A.challenge = null
    await sheet().getByText('Личный чат подключён', { exact: true }).waitFor({ timeout: 10_000 })
    await sheet().getByRole('textbox', { name: 'Время сводки' }).fill('07:15')
    await sheet().getByRole('textbox', { name: 'Часовой пояс' }).fill('Asia/Tokyo')
    await sheet().getByRole('button', { name: 'Сохранить настройки', exact: true }).click()
    await sheet().getByText('Настройки сохранены', { exact: true }).waitFor()
    assert.deepEqual(mock.tg.A.settings, { habits: true, tasks: false, daily: true, dailyTime: '07:15', timezone: 'Asia/Tokyo' })
    step('A linked again with 07:15 / Asia/Tokyo')

    // 13. Hold A's next status response (captured snapshot), then sign out with it still pending.
    mock.holdStatusFor = 'A'
    const mHold = mock.requests.length
    await sheet().getByRole('button', { name: 'Проверить подключение', exact: true }).click()
    await until(() => mock.holds.length === 1, 5000, 'held A status request')
    assert(mock.requests.slice(mHold).some((r) => r.held && r.key === 'A'), 'A status request must be held.')
    step('held A status response pending (not delivered)', { holds: mock.holds.length })

    // 14. Real sign-out with erase (no merge prompt for B).
    const mOut = mock.requests.length
    await sheet().getByRole('button', { name: 'Выйти', exact: true }).click()
    await page.getByRole('button', { name: 'Выйти и стереть с устройства' }).click()
    await page.waitForURL(/\/onboarding/)
    assert.deepEqual(telegramSince(mOut).map(tgLabel), [], 'Sign-out must not call Telegram API.')
    step('sign-out (erase) → onboarding; no Telegram API during sign-out')
    await shot('signed-out-onboarding')

    // 15. Real login as account B from onboarding.
    const mB = mock.requests.length
    await page.getByRole('textbox', { name: 'Email' }).fill(ACCOUNTS.B.email)
    await page.getByRole('textbox', { name: 'Пароль' }).fill(ACCOUNTS.B.password)
    await page.getByRole('button', { name: 'Войти', exact: true }).click()
    await page.waitForURL(/\/today/)
    const bReqs = mock.requests.slice(mB)
    assert(bReqs.every((r) => r.key !== 'A' && r.auth !== ACCOUNTS.A.token), 'After switching to B, no request may carry account A.')
    assert(bReqs.some((r) => r.key === 'B' && r.path.startsWith('/api/collections/stride_records')), 'Account B sync must run with B token.')
    step('login B via onboarding; no A token after switch', { requests: bReqs.map((r) => `${r.method} ${r.path.split('?')[0]} ${r.key}`) })

    // 16. Open B settings, then deliver A's delayed status while B is active.
    await page.getByRole('link', { name: 'Профиль' }).click()
    await page.getByRole('button', { name: 'Настройки', exact: true }).click()
    await sheet().getByText('Telegram не подключён', { exact: true }).waitFor()
    assert.equal(await sheet().getByText('user-a@example.invalid').count(), 0, 'B settings must not show A email.')
    assert.equal(await sheet().getByText('Личный чат подключён', { exact: true }).count(), 0)
    assert.equal(await sheet().getByRole('textbox', { name: 'Часовой пояс' }).inputValue(), 'UTC')
    assert.equal(await sheet().getByRole('textbox', { name: 'Время сводки' }).inputValue(), '08:00')
    assert.equal(await sheet().getByRole('button', { name: 'Подключить Telegram', exact: true }).count(), 1)
    step('B settings: own unlinked state (08:00, UTC), no A data')
    await layoutCheck('account B, unlinked')

    const hold = mock.holds[0]
    const elapsedMs = Date.now() - hold.at
    let delivery = 'delivered'
    try { await hold.release() } catch (error) { delivery = `not delivered (browser already dropped it): ${String(error.message).split('\n')[0]}` }
    await delay(3500)
    report.observations.delayedAResponse = { elapsedMsAtRelease: elapsedMs, delivery }
    assert.equal(await sheet().getByText('Личный чат подключён', { exact: true }).count(), 0, 'Delayed A status must not show connected for B.')
    assert.equal(await sheet().getByRole('textbox', { name: 'Часовой пояс' }).inputValue(), 'UTC', 'Delayed A settings must not leak into B.')
    assert.equal(await sheet().getByRole('textbox', { name: 'Время сводки' }).inputValue(), '08:00', 'Delayed A time must not leak into B.')
    assert.equal(await sheet().getByRole('button', { name: 'Отключить Telegram', exact: true }).count(), 0)
    assert.equal(await sheet().getByText('user-a@example.invalid').count(), 0)
    assert.equal(await sheet().getByRole('switch', { name: 'Задачи со временем' }).getAttribute('aria-checked'), 'true', 'A tasks=false must not leak into B.')
    step('delayed A status released while B active: no A state leaked', report.observations.delayedAResponse)
    await shot('b-after-delayed-a')

    // 16b. Same-mount switch: B linked (distinct), B status held, 'keep' sign-out keeps the sheet mounted,
    // login as A from the same sheet, then A's stale-delivered B response must not replace A's state.
    mock.tg.B = { ...mock.tg.B, initialized: true, chat: '525252', state: 'linked', challenge: null, settings: { habits: true, tasks: true, daily: true, dailyTime: '06:45', timezone: 'Europe/Berlin' } }
    await sheet().getByRole('button', { name: 'Проверить подключение', exact: true }).click()
    await sheet().getByText('Личный чат подключён', { exact: true }).waitFor()
    const heldBefore = mock.holds.length
    mock.holdStatusFor = 'B'
    await sheet().getByRole('button', { name: 'Проверить подключение', exact: true }).click()
    await until(() => mock.holds.length === heldBefore + 1, 5000, 'held B status request')
    const heldB = mock.holds.at(-1)
    assert.equal(heldB.key, 'B')
    await sheet().getByRole('button', { name: 'Выйти', exact: true }).click()
    await page.getByRole('button', { name: 'Выйти, данные оставить' }).click()
    await sheet().getByRole('textbox', { name: 'Email' }).waitFor()
    assert.equal(await sheet().getByText('Личный чат подключён', { exact: true }).count(), 0, 'Signed-out sheet must not show B connected state.')
    await sheet().getByRole('textbox', { name: 'Email' }).fill(ACCOUNTS.A.email)
    await sheet().getByRole('textbox', { name: 'Пароль' }).fill(ACCOUNTS.A.password)
    await sheet().getByRole('button', { name: 'Войти', exact: true }).click()
    await sheet().getByText(`Вход выполнен: ${ACCOUNTS.A.email}`).waitFor()
    await sheet().getByText('Личный чат подключён', { exact: true }).waitFor()
    await heldB.release()
    await delay(3000)
    assert.equal(await sheet().getByRole('textbox', { name: 'Время сводки' }).inputValue(), '07:15', 'Delivered B response must not replace A time.')
    assert.equal(await sheet().getByRole('textbox', { name: 'Часовой пояс' }).inputValue(), 'Asia/Tokyo', 'Delivered B response must not replace A timezone.')
    assert.equal(await sheet().getByText('user-b@example.invalid').count(), 0, 'A sheet must not show B email.')
    report.observations.sameMountDeliveredB = 'delivered after switch; A state kept (07:15 Asia/Tokyo)'
    step('same-mount switch (keep sign-out, login A): delivered stale B response did not leak', { time: '07:15', tz: 'Asia/Tokyo' })
    await shot('a-after-same-mount-switch')

    // 17. Final gates: no unknown/external requests, no JS errors, exact expected 503 only.
    assert.deepEqual(mock.unknown, [], `Unknown /api routes were requested: ${mock.unknown.join(', ')}`)
    assert.deepEqual(mock.externalBlocked, [], `External requests were blocked: ${mock.externalBlocked.join(', ')}`)
    assert.deepEqual(popups, [], 'No popup (e.g. t.me) may open.')
    assert.deepEqual(dialogs, [], 'No JS dialog expected.')
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`)
    assert.deepEqual(responses, mock.injected, `Unexpected HTTP errors: ${responses.join('; ')}`)
    assert(consoleErrors.every((m) => m.includes('Failed to load resource') && m.includes('503')), `Unexpected console errors: ${consoleErrors.join('; ')}`)
    step('gates: 0 unknown /api, 0 external, 0 popups, 0 page errors, only injected 503', { injected: mock.injected, consoleErrors: consoleErrors.length })

    report.observations.requestCount = mock.requests.length
    report.result = 'passed'
  } catch (error) {
    report.result = 'failed'
    report.error = error instanceof Error ? error.stack ?? error.message : String(error)
    console.error('FAILED:', error instanceof Error ? error.message : error)
    if (page) await page.screenshot({ path: join(outDir, 'failure.png') }).catch(() => {})
    throw error
  } finally {
    report.finishedAt = new Date().toISOString()
    report.unknownApiRoutes = mock.unknown
    report.externalBlocked = mock.externalBlocked
    report.pageErrors = pageErrors
    report.consoleErrors = consoleErrors
    report.httpErrors = responses
    report.popups = popups
    report.dialogs = dialogs
    writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2))
    writeFileSync(join(outDir, 'steps.log'), logLines.join('\n') + '\n')
    // Synthetic tokens/emails only; passwords are already redacted in request bodies.
    writeFileSync(join(outDir, 'requests.json'), JSON.stringify(mock.requests, null, 2))
    await context?.close().catch(() => {})
    await browser?.close().catch(() => {})
    console.log(`Artifacts: ${outDir}`)
  }
  console.log(`Telegram UI regression passed: ${report.steps.length} checks at 375×844.`)
}

await run()
