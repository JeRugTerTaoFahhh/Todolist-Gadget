import { env } from 'cloudflare:workers'
import { beforeEach, expect, test, vi } from 'vitest'
import type { BackupTables, HistoryPage, ImportCounts, RewardList } from '../shared/api'
import { freshDatabase, send, signIn, type Web } from './helpers'

let web: Web
beforeEach(async () => {
  await freshDatabase()
  web = await signIn()
})

const upload = (tables: object, id = 1) => web.web('PUT', `/api/backup/parts/${id}`, { body: tables })
const runImport = () => web.web('POST', '/api/backup/import')
const tables = () => web.read<BackupTables>('GET', '/api/backup')

async function usedForAWhile() {
  const daily = await web.quest({ name: "ยาว 'มีเครื่องหมาย\"", points: 50, repeat: 'daily', note: 'บรรทัด\nใหม่' })
  const once = await web.quest({ name: 'ครั้งเดียว', points: 30, dueOn: '2026-12-23' })
  const { completionId } = await web.complete(daily.id)
  await web.read('POST', `/api/completions/${completionId}/undo`)
  await web.complete(daily.id)
  await web.complete(once.id)
  const reward = await web.reward({ name: 'ชานม', price: 20 })
  await web.redeem(reward.id)
  const second = await (await web.redeem(reward.id)).json<{ redemptionId: number }>()
  await web.web('POST', `/api/redemptions/${second.redemptionId}/refund`)
  await web.web('DELETE', `/api/quests/${once.id}`)
}
async function newHome() {
  await freshDatabase()
  web = await signIn()
}

test('a backup restores everything into a new home', async () => {
  await usedForAWhile()
  const saved = await tables()
  const [board, history] = [await web.board(), await web.read<HistoryPage>('GET', '/api/history')]
  expect(board.balance).toBe(60)

  await newHome()
  await web.quest({ name: 'ลองใส่ไว้ก่อน' })
  const { ledger, ...rest } = saved
  await upload(rest, 1)
  await upload({ ledger }, 2)
  expect(await (await runImport()).json<ImportCounts>()).toEqual({ quests: 1, rewards: 1, balance: 60 })

  expect(await tables()).toEqual(saved)
  const { quests, balance, level, streak } = await web.board()
  expect({ quests, balance, level, streak }).toEqual({ quests: board.quests, balance: board.balance, level: board.level, streak: board.streak })
  expect((await web.read<HistoryPage>('GET', '/api/history')).entries).toEqual(history.entries)
  expect((await web.quest({ name: 'ใหม่' })).id).toBeGreaterThan(2)
})

test('never touches a home that already has points', async () => {
  await usedForAWhile()
  const saved = await tables()
  await upload(saved)
  expect((await runImport()).status).toBe(409)
  expect(await tables()).toEqual(saved)
})

test('a file that does not add up changes nothing', async () => {
  await usedForAWhile()
  const saved = await tables()
  const broken: object[] = [
    { ...saved, ledger: saved.ledger.slice(1) },
    { ...saved, completions: [] },
    { ...saved, ledger: saved.ledger.map((row) => ({ ...row, delta: 9999 })) },
    { ...saved, quests: saved.quests.map((row) => ({ ...row, starts_on: 'เมื่อวาน' })) },
    { ...saved, rewards: [] },
  ]
  await newHome()
  await web.quest({ name: 'ของเดิม' })
  const before = await tables()
  for (const file of broken) {
    await upload(file)
    expect((await runImport()).status).toBe(400)
    expect(await tables()).toEqual(before)
  }
  expect((await web.board()).balance).toBe(0)
})

test('parts from an abandoned import do not leak into the next one', async () => {
  await usedForAWhile()
  const saved = await tables()
  await newHome()
  await upload({ quests: saved.quests }, 1)
  await upload({ rewards: saved.rewards }, 2)
  await upload(saved, 1)
  expect((await runImport()).status).toBe(200)
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM import_parts').first('n')).toBe(0)
})

test('exports more rows than one chunk, in order', async () => {
  await env.DB.batch(Array.from({ length: 600 }, (_, i) => env.DB.prepare(
    "INSERT INTO ledger (delta, reason, ref_id, idempotency_key, created_at) VALUES (1, 'quest', ?1, 'k' || ?1, 0)",
  ).bind(i)))
  const { ledger } = await tables()
  expect(ledger.map(({ id }) => id)).toEqual(Array.from({ length: 600 }, (_, i) => i + 1))
})

test('needs a signed-in session', async () => {
  const { token } = await web.read<{ token: string }>('POST', '/api/widget-token')
  const headers = { Authorization: `Bearer ${token}` }
  expect((await send('GET', '/api/backup', { headers })).status).toBe(401)
  expect((await send('POST', '/api/backup/import', { headers })).status).toBe(401)
  expect((await web.read<RewardList>('GET', '/api/rewards')).rewards).toEqual([])
})

test('the file made by the web app brings back points, pictures, look and goal', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null })
  vi.stubGlobal('fetch', (path: string, init: RequestInit = {}) => web.raw(path, init))
  const { createBackup, readBackup, restore } = await import('../web/backup')

  await usedForAWhile()
  const { rewards: [reward] } = await web.read<RewardList>('GET', '/api/rewards')
  const picture = new Uint8Array(Array.from({ length: 5000 }, (_, i) => i % 256))
  await web.raw(`/api/rewards/${reward!.id}/image`, { method: 'PUT', body: picture, headers: { 'Content-Type': 'image/png' } })
  await web.read('PUT', '/api/goal', { rewardId: reward!.id })
  await web.read('PATCH', '/api/settings', { dayStart: 300, appearance: { palette: 'taro', item: 'star', unit: 'ดาว' } })
  const settings = await web.read('GET', '/api/settings')
  const file = await createBackup()
  expect(file.name).toBe('todolist-gadget-2026-12-23.json')

  await newHome()
  const backup = await readBackup(file)
  expect(await restore(backup!)).toMatchObject({ balance: 60, incomplete: false })
  expect(await web.read('GET', '/api/settings')).toEqual(settings)
  expect(new Uint8Array(await (await web.raw(`/api/rewards/${reward!.id}/image`)).arrayBuffer())).toEqual(picture)

  expect(await readBackup(new File(['{}'], 'other.json'))).toBeNull()
  expect(await readBackup(new File(['null'], 'other.json'))).toBeNull()
  expect(await readBackup(new File(['not json'], 'other.txt'))).toBeNull()
  vi.unstubAllGlobals()
})
