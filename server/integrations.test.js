import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { resilientFetch } from './brain/resilient-fetch.js'
import { runBridgeCycle } from './bridge/run.js'

it('cancels a retry during backoff and accepts calls without init', async () => {
  const request = resilientFetch({ fetcher: async () => new Response('ok') })
  expect(await (await request('local')).text()).toBe('ok')
  const controller = new AbortController()
  let calls = 0
  const retry = resilientFetch({
    fetcher: async () => { calls++; throw new Error('offline') },
    log: () => queueMicrotask(() => controller.abort()),
  })
  await expect(retry('local', { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  expect(calls).toBe(1)
})

it('replays the boundary millisecond and verifies mirror deletions', async () => {
  const row = { tbl: 'habits', rid: 'h', data: { title: 'First\nline' }, updated: '2026-12-14' }
  let rows = [row]
  let delta = []
  let saved
  const files = new Map()
  const options = {
    reader: {
      ownerStatus: async () => 'present',
      changedSince: async cursor => ({ changed: !cursor, cursor: row.updated }),
      all: async options => options?.since ? delta : rows,
    },
    state: { load: async () => saved, save: async value => { saved = value } },
    obsidian: {
      ensureVault: async () => 'local',
      putFile: async (_, path, text) => files.set(path, text),
      deleteFile: async (_, path) => files.delete(path),
    },
  }
  await runBridgeCycle(options)
  expect([...files.values()].some(text => text.includes('# First line'))).toBe(true)
  delta = [row]
  expect((await runBridgeCycle(options)).skipped).toBe(true)
  const extra = { ...row, rid: 'b', data: { title: 'Second' } }
  rows = [row, extra]
  delta = [extra]
  expect((await runBridgeCycle(options)).writes).toBeGreaterThan(0)
  delta = [{ ...extra, deleted: true }]
  await expect(runBridgeCycle(options)).rejects.toThrow('Mirror changed')
  rows = [row]
  expect((await runBridgeCycle(options)).deletes).toBeGreaterThan(0)
})

it('keeps multiline thoughts in one heading and one wiki label', async () => {
  const { buildMirror } = await import('./bridge/layout.js')
  const files = buildMirror([{ tbl: 'thoughtRecords', rid: 't', updated: '2026-12-14',
    data: { date: '2026-12-14', automaticThought: 'one\ntwo|three]]' } }])
  const text = [...files.values()].join('\n')
  expect(text).toContain('one two|three]]')
  expect(text).toContain('|one two three  ]]')
})

it('keeps the wiki write lock inside the repository and recovers a stale one', async () => {
  const { createStrideMcp } = await import('./mcp/stride-mcp.js')
  const { WIKI_VAULT_ID } = await import('./shared/vault-guard.js')
  const vaultsDir = mkdtempSync(join(tmpdir(), 'stride-wiki-'))
  const wiki = join(vaultsDir, WIKI_VAULT_ID)
  const lock = join(wiki, '.git', 'stride-wiki-write.lock')
  try {
    mkdirSync(join(wiki, '.git'), { recursive: true })
    writeFileSync(join(wiki, 'index.md'), 'old')
    let duringWrite
    const vaultIndex = {
      syncFromDisk: () => { duringWrite = [existsSync(lock), readdirSync(vaultsDir)] },
      validateLinks: () => ({ ok: true, errors: [] }),
      upsertDocument: () => {},
    }
    const mcp = createStrideMcp({ vaultIndex, vaultsDir })
    const write = () => mcp.handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'wiki_stage_write', arguments: { path: 'index.md', content: 'new' } } })
    expect(JSON.stringify(await write())).not.toContain('wiki-busy')
    expect(duringWrite).toEqual([true, [WIKI_VAULT_ID]])
    expect(readFileSync(join(wiki, 'index.md'), 'utf8')).toBe('new')
    expect(readdirSync(wiki).sort()).toEqual(['.git', 'index.md'])
    expect(existsSync(lock)).toBe(false)
    writeFileSync(lock, '')
    expect(JSON.stringify(await write())).toContain('wiki-busy')
    const old = new Date(Date.now() - 3_600_000)
    utimesSync(lock, old, old)
    expect(JSON.stringify(await write())).not.toContain('wiki-busy')
    expect(existsSync(lock)).toBe(false)
  } finally {
    rmSync(vaultsDir, { recursive: true, force: true })
  }
})
