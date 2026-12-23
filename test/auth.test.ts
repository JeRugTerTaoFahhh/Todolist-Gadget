import { env } from 'cloudflare:workers'
import type { WidgetSummary } from '../shared/api'
import { beforeEach, expect, it } from 'vitest'
import { at, freshDatabase, PASSWORD, send, signIn } from './helpers'

beforeEach(freshDatabase)
const login = (password: string, ip = '1.1.1.1') => send('POST', '/api/login', { body: { password }, headers: { 'CF-Connecting-IP': ip } })
const widgetSummary = (token: string) => send('GET', '/api/widget/summary', { headers: { Authorization: `Bearer ${token}` } })

it('refuses every private route without a session or token', async () => {
  const routes = ['GET /api/dashboard', 'GET /api/quests', 'POST /api/redemptions', 'GET /api/settings', 'POST /api/widget-token',
    'GET /api/widget/summary', 'POST /api/widget/complete', 'GET /api/nothing']
  for (const route of routes) {
    const [method, path] = route.split(' ') as [string, string]
    expect((await send(method, path)).status, route).toBe(401)
  }
})

it('sets a locked-down cookie that logout ends', async () => {
  const header = (await login(PASSWORD)).headers.get('Set-Cookie')!
  for (const flag of ['__Host-session=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(header).toContain(flag)
  const { web } = await signIn()
  expect((await web('GET', '/api/settings')).status).toBe(200)
  await web('POST', '/api/logout')
  expect((await web('GET', '/api/settings')).status).toBe(401)
})

it('ends a session after 90 days', async () => {
  const { web } = await signIn()
  at('2027-03-24T12:00:00+07:00')
  expect((await web('GET', '/api/settings')).status).toBe(401)
})

it('blocks an address after five wrong tries, even in parallel, for 15 minutes', async () => {
  const statuses = (await Promise.all(Array.from({ length: 12 }, () => login('wrong')))).map((r) => r.status)
  expect(statuses.filter((s) => s === 401)).toHaveLength(5)
  expect((await login(PASSWORD)).status).toBe(429)
  expect((await login(PASSWORD, '2.2.2.2')).status).toBe(200)
  at('2026-12-23T12:15:01+07:00')
  expect((await login(PASSWORD)).status).toBe(200)
})

it('refuses writes that come from another site', async () => {
  const { web } = await signIn()
  const from = (origin: string) => web('POST', '/api/quests', { body: { name: 'x' }, headers: { Origin: origin } })
  expect((await from('https://evil.test')).status).toBe(403)
  expect((await from('https://todo.test')).status).toBe(200)
})

it('stores no usable secret', async () => {
  const { cookie, read } = await signIn()
  const { token } = await read<{ token: string }>('POST', '/api/widget-token')
  const dump = JSON.stringify(await env.DB.batch([env.DB.prepare('SELECT * FROM sessions'), env.DB.prepare('SELECT * FROM widget_token')]))
  expect(dump).not.toContain(cookie.split('=')[1])
  expect(dump).not.toContain(token)
})

it('limits the widget token to reading, completing and a five-minute undo', async () => {
  const { quest, read } = await signIn()
  const { id } = await quest({ points: 20 })
  const { token } = await read<{ token: string }>('POST', '/api/widget-token')
  const widget = (method: string, path: string, body?: unknown, key = '') =>
    send(method, path, { body, headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': key } })

  for (const [method, path] of [['POST', '/api/redemptions'], ['DELETE', `/api/quests/${id}`], ['GET', '/api/settings'], ['POST', '/api/widget-token']] as const) {
    expect((await widget(method, path, method === 'POST' ? { rewardId: 1 } : undefined)).status, path).toBe(401)
  }
  expect((await widget('POST', '/api/widget/redeem', {})).status).toBe(404)

  const summary = await (await widget('GET', '/api/widget/summary')).json<WidgetSummary>()
  expect(summary).toMatchObject({ balance: 0, remaining: 1, appearance: { item: 'candy' }, colors: { light: { ground: '#eef5f2' } }, day: '2026-12-23' })
  const occurrence = { questId: id, occurrenceDate: '2026-12-23', attempt: 1 }
  expect((await widget('POST', '/api/widget/complete', occurrence, 'other')).status).toBe(400)
  const done = await widget('POST', '/api/widget/complete', occurrence, `quest:${id}:2026-12-23:1`)
  const { completionId, balance } = await done.json<{ completionId: number; balance: number }>()
  expect(balance).toBe(20)

  at('2026-12-23T12:05:01+07:00')
  expect((await widget('POST', '/api/widget/undo', { completionId })).status).toBe(409)
  at('2026-12-23T12:04:59+07:00')
  expect((await widget('POST', '/api/widget/undo', { completionId })).status).toBe(200)
})

it('stops the old widget token when a new one is issued or it is revoked', async () => {
  const { read, web } = await signIn()
  const first = await read<{ token: string }>('POST', '/api/widget-token')
  const second = await read<{ token: string }>('POST', '/api/widget-token')
  expect((await widgetSummary(first.token)).status).toBe(401)
  expect((await widgetSummary(second.token)).status).toBe(200)
  await web('DELETE', '/api/widget-token')
  expect((await widgetSummary(second.token)).status).toBe(401)
})
