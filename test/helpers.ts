import { applyD1Migrations, reset, type D1Migration } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { expect, vi } from 'vitest'
import type { dashboard, widgetSummary } from '../worker/overview'
import type { Quest } from '../worker/quests'
import type { Reward } from '../worker/rewards'

export const PASSWORD = 'correct horse battery'
export const NOON = new Date('2026-12-23T12:00:00+07:00') // a Wednesday
export type Dashboard = Awaited<ReturnType<typeof dashboard>>
export type Summary = Awaited<ReturnType<typeof widgetSummary>>
type Options = { body?: unknown; headers?: Record<string, string> }

export const at = (time: string) => vi.setSystemTime(new Date(time))
export const send = (method: string, path: string, { body, headers }: Options = {}) =>
  exports.default.fetch(`https://todo.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })

export async function freshDatabase() {
  vi.useFakeTimers({ toFake: ['Date'], now: NOON })
  await reset()
  await applyD1Migrations(env.DB, (env as unknown as { TEST_MIGRATIONS: D1Migration[] }).TEST_MIGRATIONS)
}

export async function signIn() {
  const response = await send('POST', '/api/login', { body: { password: PASSWORD } })
  expect(response.status).toBe(200)
  const cookie = response.headers.get('Set-Cookie')!.split(';')[0]!
  const web = (method: string, path: string, { body, headers }: Options = {}) => send(method, path, { body, headers: { Cookie: cookie, ...headers } })
  const read = async <T>(method: string, path: string, body?: unknown) => {
    const reply = await web(method, path, { body })
    expect(reply.status, await reply.clone().text()).toBeLessThan(300)
    return reply.json<T>()
  }
  const completeWith = (o: { questId: number; occurrenceDate: string; attempt: number }) => web('POST', '/api/completions', {
    body: { questId: o.questId, occurrenceDate: o.occurrenceDate, attempt: o.attempt },
    headers: { 'Idempotency-Key': `quest:${o.questId}:${o.occurrenceDate}:${o.attempt}` },
  })
  const board = () => read<Dashboard>('GET', '/api/dashboard')
  const complete = async (questId: number) => {
    const quest = (await board()).quests.find((q) => q.questId === questId)
    if (!quest) throw new Error(`quest ${questId} is not on the dashboard`)
    const reply = await completeWith(quest)
    expect(reply.status, await reply.clone().text()).toBe(200)
    return reply.json<{ completionId: number; points: number; balance: number; repeated: boolean }>()
  }
  return {
    cookie, web, read, completeWith, board, complete,
    quest: (fields: Record<string, unknown>) => read<Quest>('POST', '/api/quests', { name: 'ภารกิจ', ...fields }),
    reward: (fields: Record<string, unknown>) => read<Reward>('POST', '/api/rewards', { name: 'รางวัล', ...fields }),
    redeem: (rewardId: number, key: string = crypto.randomUUID()) =>
      web('POST', '/api/redemptions', { body: { rewardId }, headers: { 'Idempotency-Key': key } }),
  }
}
export type Web = Awaited<ReturnType<typeof signIn>>

export const ledgerSum = () => env.DB.prepare(
  `SELECT COALESCE(SUM(delta), 0) AS points, COALESCE(SUM(CASE WHEN reason IN ('quest', 'undo') THEN delta END), 0) AS xp FROM ledger`,
).first<{ points: number; xp: number }>()
export const cached = () => env.DB.prepare('SELECT points, xp FROM balance').first<{ points: number; xp: number }>()
