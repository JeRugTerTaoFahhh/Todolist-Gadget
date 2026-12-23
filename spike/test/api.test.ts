import { applyD1Migrations, type D1Migration } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type Summary = { balance: number; occurrenceDate: string; dayEndsAt: number; quests: { id: number; attempt: number; done: boolean }[] }

const call = (method: string, path: string, body?: { questId: number; occurrenceDate: string; attempt: number }, token = 'test-token') =>
  exports.default.fetch(`https://trial.test${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && { 'Idempotency-Key': `${body.questId}:${body.occurrenceDate}:${body.attempt}` }),
    },
    body: body && JSON.stringify(body),
  })
const summary = async () => (await call('GET', '/api/widget/summary')).json<Summary>()

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T12:00:00+07:00') })
  await applyD1Migrations(env.DB, (env as unknown as { TEST_MIGRATIONS: D1Migration[] }).TEST_MIGRATIONS)
  await call('POST', '/api/trial/reset')
})
afterEach(() => vi.useRealTimers())

const first = { questId: 1, occurrenceDate: '2026-12-23', attempt: 1 }

it('rejects a missing or wrong token', async () => {
  expect((await call('GET', '/api/widget/summary', undefined, 'wrong')).status).toBe(401)
  expect((await exports.default.fetch('https://trial.test/api/widget/summary')).status).toBe(401)
})

it('gives points once for ten simultaneous taps', async () => {
  const replies = await Promise.all(Array.from({ length: 10 }, () => call('POST', '/api/widget/complete', first)))
  const bodies = await Promise.all(replies.map((r) => r.json<{ repeated: boolean }>()))
  expect(replies.every((r) => r.status === 200)).toBe(true)
  expect(bodies.filter((b) => !b.repeated)).toHaveLength(1)
  expect((await summary()).balance).toBe(5)
})

it('allows a new attempt after undo and refuses the stale one', async () => {
  await call('POST', '/api/widget/complete', first)
  expect((await call('POST', '/api/widget/undo', first)).status).toBe(200)
  expect((await summary()).quests[0]).toMatchObject({ attempt: 2, done: false })
  expect((await call('POST', '/api/widget/complete', first)).status).toBe(409)
  expect((await call('POST', '/api/widget/complete', { ...first, attempt: 2 })).status).toBe(200)
  expect((await summary()).balance).toBe(5)
})

it('refuses undo after five minutes', async () => {
  await call('POST', '/api/widget/complete', first)
  vi.setSystemTime(Date.now() + 5 * 60_000 + 1)
  expect((await call('POST', '/api/widget/undo', first)).status).toBe(409)
})

it('starts a new day at 04:00 Bangkok, not at midnight', async () => {
  vi.setSystemTime(new Date('2026-12-24T03:59:59+07:00'))
  expect(await summary()).toMatchObject({ occurrenceDate: '2026-12-23', dayEndsAt: Date.parse('2026-12-24T04:00:00+07:00') })
  vi.setSystemTime(new Date('2026-12-24T04:00:00+07:00'))
  expect((await summary()).occurrenceDate).toBe('2026-12-24')
  expect((await call('POST', '/api/widget/complete', first)).status).toBe(409)
})

it('keeps timing results after a reset', async () => {
  await call('POST', '/api/widget/complete', first)
  await call('POST', '/api/trial/reset')
  const report = await (await call('GET', '/api/trial/report')).json<{ completions: unknown[] }>()
  expect((await summary()).balance).toBe(0)
  expect(report.completions.length).toBeGreaterThan(0)
})

it('refuses unknown quests, skipped attempts and other actions', async () => {
  expect((await call('POST', '/api/widget/complete', { ...first, questId: 99 })).status).toBe(409)
  expect((await call('POST', '/api/widget/complete', { ...first, attempt: 3 })).status).toBe(409)
  expect((await call('POST', '/api/widget/redeem')).status).toBe(404)
})
