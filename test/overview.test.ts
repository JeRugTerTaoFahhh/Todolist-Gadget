import { beforeEach, expect, it } from 'vitest'
import type { HistoryEntry } from '../worker/overview'
import { at, freshDatabase, signIn, type Web } from './helpers'

let web: Web
beforeEach(async () => {
  await freshDatabase()
  web = await signIn()
})
const page = (query = '') => web.read<{ entries: HistoryEntry[]; next: number | null }>('GET', `/api/history${query}`)

it('counts the streak without breaking it before today is done', async () => {
  const { id } = await web.quest({ repeat: 'daily' })
  expect((await web.board()).streak).toBe(0)
  for (const day of [23, 24, 25]) {
    at(`2026-12-${day}T12:00:00+07:00`)
    await web.complete(id)
  }
  expect((await web.board()).streak).toBe(3)
  at('2026-12-26T12:00:00+07:00')
  expect((await web.board()).streak).toBe(3)
  at('2026-12-27T12:00:00+07:00')
  expect((await web.board()).streak).toBe(0)
})

it('shows seven days ending today', async () => {
  await web.complete((await web.quest({ points: 20 })).id)
  const { week } = await web.board()
  expect(week).toHaveLength(7)
  expect(week[0]).toEqual({ day: '2026-12-17', points: 0 })
  expect(week[6]).toEqual({ day: '2026-12-23', points: 20 })
})

it('lists every point change from the ledger, filtered and grouped by the user’s day', async () => {
  const quest = await web.quest({ name: 'วิ่ง', points: 50, repeat: 'daily' })
  const { completionId } = await web.complete(quest.id)
  await web.read('POST', `/api/completions/${completionId}/undo`)
  at('2026-12-24T02:00:00+07:00')
  await web.complete(quest.id)
  const reward = await web.reward({ name: 'ชาบู', price: 30 })
  const { redemptionId } = await (await web.redeem(reward.id)).json<{ redemptionId: number }>()
  await web.read('POST', `/api/redemptions/${redemptionId}/refund`)

  const { entries } = await page()
  expect(entries.map(({ reason, delta, name, canUndo }) => [reason, delta, name, canUndo])).toEqual([
    ['refund', 30, 'ชาบู', false], ['redeem', -30, 'ชาบู', false], ['quest', 50, 'วิ่ง', true], ['undo', -50, 'วิ่ง', false], ['quest', 50, 'วิ่ง', false],
  ])
  expect(new Set(entries.map((e) => e.day))).toEqual(new Set(['2026-12-23']))
  expect((await page('?type=reversals')).entries.map((e) => e.reason)).toEqual(['refund', 'undo'])
  expect((await web.web('GET', '/api/history?type=toString')).status).toBe(400)
})

it('pages through history without gaps or repeats', async () => {
  const { id } = await web.quest({ repeat: 'daily' })
  for (let i = 0; i < 26; i++) {
    const { completionId } = await web.complete(id)
    await web.read('POST', `/api/completions/${completionId}/undo`)
  }
  const first = await page()
  const second = await page(`?before=${first.next}`)
  expect([first.entries.length, second.entries.length, second.next]).toEqual([50, 2, null])
  expect(new Set([...first.entries, ...second.entries].map((e) => e.id)).size).toBe(52)
})

it('changes settings one field at a time and refuses unknown ones', async () => {
  await web.read('PATCH', '/api/settings', { appearance: { item: 'star', accent: '#112233' } })
  await web.read('PATCH', '/api/settings', { dayStart: 0, appearance: { unit: 'ดาว' } })
  expect(await web.read('GET', '/api/settings')).toMatchObject({
    timezone: 'Asia/Bangkok', dayStart: 0, appearance: { item: 'star', accent: '#112233', unit: 'ดาว', density: 'airy' },
  })
  for (const body of [{ timezone: 'Mars/Base' }, { dayStart: 1440 }, { appearance: { accent: 'red' } }, { appearance: { constructor: 1 } }]) {
    expect((await web.web('PATCH', '/api/settings', { body })).status, JSON.stringify(body)).toBe(400)
  }
})
