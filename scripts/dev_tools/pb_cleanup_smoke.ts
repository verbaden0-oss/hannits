/**
 * pb_cleanup_smoke.ts — удалить тестовых пользователей sync_smoke (email smoke-*@stride.local) и их записи (каскадно).
 *   $env:PB_URL=…; $env:PB_ADMIN_EMAIL=…; $env:PB_ADMIN_PASSWORD=…; bun scripts/dev_tools/pb_cleanup_smoke.ts
 */

const url = process.env.PB_URL ?? 'http://127.0.0.1:8090'
const auth = await fetch(`${url}/api/collections/_superusers/auth-with-password`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ identity: process.env.PB_ADMIN_EMAIL, password: process.env.PB_ADMIN_PASSWORD }),
})
const body: unknown = await auth.json()
const token = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).token : undefined
if (typeof token !== 'string') {
  console.error(`вход суперпользователя: ${auth.status}`)
  process.exit(1)
}
const filter = encodeURIComponent('email ~ "smoke-" && email ~ "@stride.local"')
const list: unknown = await (await fetch(`${url}/api/collections/users/records?perPage=200&filter=${filter}`, { headers: { Authorization: token } })).json()
const items = typeof list === 'object' && list !== null && Array.isArray((list as Record<string, unknown>).items) ? ((list as Record<string, unknown>).items as unknown[]) : []
let removed = 0
for (const item of items) {
  const id = typeof item === 'object' && item !== null ? (item as Record<string, unknown>).id : undefined
  if (typeof id !== 'string') continue
  const res = await fetch(`${url}/api/collections/users/records/${id}`, { method: 'DELETE', headers: { Authorization: token } })
  if (res.status === 204) removed++
}
console.log(`удалено тестовых пользователей: ${removed} из ${items.length}`)
