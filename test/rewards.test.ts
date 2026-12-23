import { env } from 'cloudflare:workers'
import { beforeEach, expect, it } from 'vitest'
import type { Reward } from '../worker/rewards'
import { at, cached, freshDatabase, signIn, type Web } from './helpers'

let web: Web
const earn = async (points: number) => web.complete((await web.quest({ points })).id)
const stockOf = async (id: number) =>
  (await web.read<{ rewards: Reward[] }>('GET', '/api/rewards')).rewards.find((r) => r.id === id)!.stock
beforeEach(async () => {
  await freshDatabase()
  web = await signIn()
})

it('lets only one of two simultaneous redemptions through when points cover one', async () => {
  await earn(100)
  const { id } = await web.reward({ price: 60 })
  const statuses = (await Promise.all([web.redeem(id), web.redeem(id)])).map((r) => r.status)
  expect(statuses.toSorted()).toEqual([200, 409])
  expect(await cached()).toEqual({ points: 40, xp: 100 })
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM redemptions').first('n')).toBe(1)
})

it('charges once when the same request is sent again', async () => {
  await earn(100)
  const { id } = await web.reward({ price: 30, stock: 5 })
  const key = crypto.randomUUID()
  const replies = await Promise.all(Array.from({ length: 5 }, () => web.redeem(id, key)))
  expect(replies.map((r) => r.status)).toEqual(Array(5).fill(200))
  expect((await cached())!.points).toBe(70)
  expect(await stockOf(id)).toBe(4)
})

it('says how many points are missing', async () => {
  await earn(10)
  const reply = await web.redeem((await web.reward({ price: 25 })).id)
  expect(reply.status).toBe(409)
  expect(await reply.json()).toEqual({ message: 'แลกไม่ได้ ขาดอีก 15 แต้ม', missing: 15 })
})

it('sells the last one once and takes no points for the refused request', async () => {
  await earn(100)
  const { id } = await web.reward({ price: 10, stock: 1 })
  const replies = await Promise.all([web.redeem(id), web.redeem(id)])
  expect(replies.map((r) => r.status).toSorted()).toEqual([200, 409])
  expect(await stockOf(id)).toBe(0)
  expect((await cached())!.points).toBe(90)
})

it('keeps the level after redeeming', async () => {
  await earn(300)
  const before = (await web.board()).level
  await web.redeem((await web.reward({ price: 300 })).id)
  expect(await web.board()).toMatchObject({ balance: 0, level: before })
})

it('refunds an unused item once and restores stock, but never a used one', async () => {
  await earn(100)
  const { id } = await web.reward({ price: 40, stock: 2 })
  const kept = await (await web.redeem(id)).json<{ redemptionId: number }>()
  const used = await (await web.redeem(id)).json<{ redemptionId: number }>()
  await web.read('POST', `/api/redemptions/${used.redemptionId}/use`)
  expect((await web.web('POST', `/api/redemptions/${used.redemptionId}/refund`)).status).toBe(409)
  await Promise.all([1, 2, 3].map(() => web.read('POST', `/api/redemptions/${kept.redemptionId}/refund`)))
  expect((await web.web('POST', `/api/redemptions/${kept.redemptionId}/use`)).status).toBe(409)
  expect(await cached()).toEqual({ points: 60, xp: 100 })
  expect(await stockOf(id)).toBe(1)
  expect((await web.read<{ items: unknown[] }>('GET', '/api/redemptions')).items).toHaveLength(1)
})

it('charges the price at the time of redeeming and refunds the same amount', async () => {
  await earn(100)
  const { id } = await web.reward({ price: 40 })
  const { redemptionId } = await (await web.redeem(id)).json<{ redemptionId: number }>()
  await web.read('PATCH', `/api/rewards/${id}`, { price: 90 })
  await web.read('POST', `/api/redemptions/${redemptionId}/refund`)
  expect((await cached())!.points).toBe(100)
})

it('pins one goal and clears it when that reward is deleted', async () => {
  await earn(60)
  const { id } = await web.reward({ name: 'ชาบู', price: 240 })
  await web.read('PUT', '/api/goal', { rewardId: id })
  expect((await web.board()).goal).toMatchObject({ name: 'ชาบู', remaining: 180, progress: 0.25 })
  await web.web('DELETE', `/api/rewards/${id}`)
  expect((await web.board()).goal).toBeNull()
  expect((await web.redeem(id)).status).toBe(404)
})

it('estimates days only after three days of data', async () => {
  const quest = await web.quest({ points: 20, repeat: 'daily' })
  const { id } = await web.reward({ price: 100 })
  const days = async () => (await web.read<{ rewards: { id: number; estimatedDays: number | null }[] }>('GET', '/api/rewards')).rewards.find((r) => r.id === id)!.estimatedDays
  await web.complete(quest.id)
  at('2026-12-24T12:00:00+07:00')
  await web.complete(quest.id)
  expect(await days()).toBeNull()
  at('2026-12-25T12:00:00+07:00')
  await web.complete(quest.id)
  expect(await days()).toBe(5)
  expect(await web.read('GET', '/api/rewards/estimate?price=110')).toEqual({ estimatedDays: 6 })
  expect((await web.web('GET', '/api/rewards/estimate')).status).toBe(400)
})

it('stores a reward image and refuses other files', async () => {
  const { id } = await web.reward({ price: 10 })
  const put = (type: string, size: number) => web.web('PUT', `/api/rewards/${id}/image`, { headers: { 'Content-Type': type }, body: 'x'.repeat(size) })
  expect((await put('image/svg+xml', 10)).status).toBe(415)
  expect((await put('image/webp', 300_001)).status).toBe(413)
  expect((await put('image/webp', 100)).status).toBe(200)
  const image = await web.web('GET', `/api/rewards/${id}/image`)
  expect(image.headers.get('Content-Type')).toBe('image/webp')
  expect((await image.arrayBuffer()).byteLength).toBe(102)
})
