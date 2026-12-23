import { env } from 'cloudflare:workers'
import { beforeEach, expect, it } from 'vitest'
import type { Quest } from '../shared/api'
import { at, cached, freshDatabase, ledgerSum, signIn, type Web } from './helpers'

let web: Web
beforeEach(async () => {
  await freshDatabase()
  web = await signIn()
})

it('needs only a name: 10 points, once', async () => {
  expect(await web.quest({ name: '  จ่ายค่าไฟ ' })).toMatchObject({ name: 'จ่ายค่าไฟ', points: 10, repeat: 'once' })
})

it.each([
  [{ name: ' ' }], [{ points: 0 }], [{ points: 501 }], [{ points: 1.5 }], [{ points: '10' }], [{ repeat: 'yearly' }],
  [{ repeat: 'weekly' }], [{ repeat: 'weekly', weekdays: 128 }], [{ dueOn: '2026-02-30' }],
])('refuses %j', async (fields) => {
  expect((await web.web('POST', '/api/quests', { body: { name: 'x', ...fields } })).status).toBe(400)
})

it('gives points once for ten simultaneous taps', async () => {
  await web.quest({ points: 20 })
  const [quest] = (await web.board()).quests
  const replies = await Promise.all(Array.from({ length: 10 }, () => web.completeWith(quest!)))
  const bodies = await Promise.all(replies.map((r) => r.json<{ repeated: boolean }>()))
  expect(replies.map((r) => r.status)).toEqual(Array(10).fill(200))
  expect(bodies.filter((b) => !b.repeated)).toHaveLength(1)
  expect(await cached()).toEqual({ points: 20, xp: 20 })
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM ledger').first('n')).toBe(1)
})

it('undoes once, then counts a new completion as the next attempt', async () => {
  const { id } = await web.quest({ points: 20 })
  const [first] = (await web.board()).quests
  const { completionId } = await web.complete(id)
  const undos = await Promise.all([1, 2, 3].map(() => web.web('POST', `/api/completions/${completionId}/undo`)))
  expect(undos.map((r) => r.status)).toEqual([200, 200, 200])
  expect(await cached()).toEqual({ points: 0, xp: 0 })
  expect((await web.board()).quests[0]).toMatchObject({ attempt: 2, done: false })
  expect((await web.completeWith(first!)).status).toBe(409)
  await web.complete(id)
  expect(await cached()).toEqual({ points: 20, xp: 20 })
})

it('refuses an undo that would make the balance negative and says how much is missing', async () => {
  const { id } = await web.quest({ points: 20 })
  const { completionId } = await web.complete(id)
  const reward = await web.reward({ price: 15 })
  expect((await web.redeem(reward.id)).status).toBe(200)
  const reply = await web.web('POST', `/api/completions/${completionId}/undo`)
  expect(reply.status).toBe(409)
  expect(await reply.json()).toEqual({ message: 'ยกเลิกไม่ได้ ขาดอีก 15 แต้ม', missing: 15 })
  expect((await web.board()).quests[0]!.done).toBe(true)
  expect(await cached()).toEqual({ points: 5, xp: 20 })
})

it('keeps old history when the points or name change', async () => {
  const { id } = await web.quest({ name: 'เดิม', points: 20, repeat: 'daily' })
  await web.complete(id)
  await web.read('PATCH', `/api/quests/${id}`, { name: 'ใหม่', points: 40 })
  const { entries } = await web.read<{ entries: unknown[] }>('GET', '/api/history')
  expect(entries).toMatchObject([{ name: 'เดิม', delta: 20 }])
  expect(await cached()).toEqual({ points: 20, xp: 20 })
})

it('brings a daily quest back at 04:00, not at midnight', async () => {
  const { id } = await web.quest({ repeat: 'daily' })
  await web.complete(id)
  at('2026-12-24T00:30:00+07:00')
  expect((await web.board()).quests[0]).toMatchObject({ occurrenceDate: '2026-12-23', done: true })
  at('2026-12-24T04:00:00+07:00')
  const board = await web.board()
  expect(board.quests[0]).toMatchObject({ occurrenceDate: '2026-12-24', attempt: 1, done: false })
  expect(board.remaining).toBe(1)
  expect((await web.completeWith({ questId: id, occurrenceDate: '2026-12-23', attempt: 2 })).status).toBe(409)
  await web.complete(id)
  expect((await cached())!.points).toBe(20)
})

it('shows weekly quests only on their days', async () => {
  const { id } = await web.quest({ repeat: 'weekly', weekdays: 0b0010000 }) // Thursday
  expect((await web.board()).quests).toHaveLength(0)
  expect((await web.completeWith({ questId: id, occurrenceDate: '2026-12-23', attempt: 1 })).status).toBe(409)
  at('2026-12-24T12:00:00+07:00')
  expect((await web.board()).quests).toHaveLength(1)
})

it('keeps an unfinished one-time quest, and drops a finished one the next day', async () => {
  const { id } = await web.quest({})
  at('2026-12-26T12:00:00+07:00')
  expect((await web.board()).quests[0]).toMatchObject({ occurrenceDate: '2026-12-23', done: false })
  const { completionId } = await web.complete(id)
  expect((await web.board()).quests[0]!.done).toBe(true)
  at('2026-12-27T12:00:00+07:00')
  expect((await web.board()).quests).toHaveLength(0)
  await web.read('POST', `/api/completions/${completionId}/undo`)
  expect((await web.board()).quests[0]).toMatchObject({ attempt: 2, done: false })
})

it('puts one-time quests with a later due date under upcoming', async () => {
  await web.quest({ dueOn: '2026-12-25' })
  expect(await web.board()).toMatchObject({ quests: [], remaining: 0, upcoming: [{ dueOn: '2026-12-25' }] })
  at('2026-12-25T12:00:00+07:00')
  expect((await web.board()).remaining).toBe(1)
})

it('handles a daily quest turned into a one-time quest on the day it was done', async () => {
  const { id } = await web.quest({ repeat: 'daily' })
  await web.complete(id)
  await web.read('PATCH', `/api/quests/${id}`, { repeat: 'once' })
  expect((await web.board()).quests[0]!.done).toBe(true)
  at('2026-12-24T12:00:00+07:00')
  expect((await web.board()).quests).toHaveLength(0)
})

it('hides archived and deleted quests but keeps their points', async () => {
  const a = await web.quest({ repeat: 'daily' })
  const b = await web.quest({ repeat: 'daily' })
  await web.complete(a.id)
  await web.complete(b.id)
  await web.read('PATCH', `/api/quests/${a.id}`, { archived: true })
  expect((await web.web('DELETE', `/api/quests/${b.id}`)).status).toBe(204)
  expect((await web.board()).quests).toHaveLength(0)
  expect((await web.read<{ quests: Quest[] }>('GET', '/api/quests')).quests).toMatchObject([{ id: a.id, archived: true }])
  expect((await cached())!.points).toBe(20)
})

it('saves a new order', async () => {
  const ids = [(await web.quest({})).id, (await web.quest({})).id, (await web.quest({})).id]
  const order = [ids[2]!, ids[0]!, ids[1]!]
  await web.read('PUT', '/api/quests/order', { ids: order })
  expect((await web.board()).quests.map((q) => q.questId)).toEqual(order)
})

it('never lets the ledger be edited or deleted', async () => {
  await web.complete((await web.quest({})).id)
  await expect(env.DB.prepare('UPDATE ledger SET delta = 500').run()).rejects.toThrow('append-only')
  await expect(env.DB.prepare('DELETE FROM ledger').run()).rejects.toThrow('append-only')
  expect(await cached()).toEqual(await ledgerSum())
})

it('says what to do when no weekday is chosen', async () => {
  const reply = await web.web('POST', '/api/quests', { body: { name: 'ว่ายน้ำ', repeat: 'weekly', weekdays: 0 } })
  expect(await reply.json()).toEqual({ message: 'เลือกอย่างน้อยหนึ่งวัน' })
})
