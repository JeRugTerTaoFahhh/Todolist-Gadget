import { beforeEach, expect, test, vi } from 'vitest'
import type { Quest } from '../shared/api'
import { at, freshDatabase, send, signIn, type Web } from './helpers'
import { createScriptable, flatten, type Run } from './scriptable'

let web: Web
let online: boolean
let sent: { url: string; headers: Record<string, string> }[]
let phone: ReturnType<typeof createScriptable>

async function run(options: Run, drawn = false) {
  const { stubs, shown } = phone.globals(options)
  for (const [name, value] of Object.entries(stubs)) vi.stubGlobal(name, value)
  try {
    await import(/* @vite-ignore */ `../widget/Todolist-Gadget.js?run=${crypto.randomUUID()}${drawn ? '&drawn' : ''}`)
  } finally {
    vi.unstubAllGlobals()
  }
  const all = shown.widget ? flatten(shown.widget) : []
  return {
    alerts: shown.alerts,
    url: shown.widget?.url,
    refreshAt: (shown.widget?.refreshAfterDate as Date | undefined)?.getTime(),
    texts: all.flatMap(({ text }) => text ?? []),
    actions: all.flatMap(({ action }) => action?.id ?? []),
    all,
    images: all.flatMap(({ image }) => image ?? []) as { pieces?: number; symbol?: string }[],
  }
}
const rows = (actions: string[]) => actions.filter((id) => !id.startsWith('undo'))
const balance = async () => (await web.board()).balance

beforeEach(async () => {
  await freshDatabase()
  web = await signIn()
  online = true
  sent = []
  phone = createScriptable(async (url, init) => {
    sent.push({ url, headers: init.headers })
    if (!online) throw new Error('offline')
    return send(init.method, new URL(url).pathname, { body: init.body && JSON.parse(init.body), headers: init.headers })
  })
  const { token } = await web.read<{ token: string }>('POST', '/api/widget-token')
  phone.device.keychain.set('todolist-gadget-token', token)
})

const addQuests = async (...points: number[]) => {
  const quests: Quest[] = []
  for (const [i, value] of points.entries()) quests.push(await web.quest({ name: `ข้อ ${i + 1}`, points: value, repeat: 'daily' }))
  return quests
}

test('medium shows three quests and large shows six', async () => {
  await addQuests(5, 10, 15, 20, 25, 30, 35)
  expect((await run({ family: 'medium' })).actions).toHaveLength(3)
  expect((await run({ family: 'large' })).actions).toHaveLength(6)
})

test('fast taps on one row pay once and never reach the next row', async () => {
  await addQuests(5, 10, 15, 20)
  let view = await run({ family: 'medium' })
  for (let i = 0; i < 6; i++) view = await run({ family: 'medium', action: rows(view.actions)[0] })
  expect(view.texts).toContain('ได้ 5')
  expect(rows(view.actions)).toHaveLength(3)
  expect(await balance()).toBe(5)

  at('2026-12-23T12:00:10+07:00')
  view = await run({ family: 'medium', action: 'next' })
  expect(rows(view.actions).map((id) => id.split('|')[0])).toEqual(['complete', 'complete', 'complete'])
  expect(await balance()).toBe(5)
})

test('two quests finished on the widget reach the web exactly once, and undo takes one back', async () => {
  await addQuests(5, 10)
  let view = await run({ family: 'medium' })
  const [first, second] = view.actions
  await run({ family: 'medium', action: first })
  view = await run({ family: 'medium', action: second })
  expect(await balance()).toBe(15)

  const undo = view.actions.find((id) => id.startsWith('undo'))!
  view = await run({ family: 'medium', action: undo })
  expect(view.texts).toContain('ยกเลิกแล้ว')
  expect(await balance()).toBe(5)

  await run({ family: 'medium', action: rows(view.actions)[1] })
  expect(await balance()).toBe(15)
})

test('a tap without internet says it was not saved and keeps the last data with its time', async () => {
  await addQuests(5, 10)
  const { actions } = await run({ family: 'medium' })
  online = false
  at('2026-12-23T12:20:00+07:00')
  const view = await run({ family: 'medium', action: actions[0] })
  expect(view.texts.some((text) => text.startsWith('ยังไม่บันทึก'))).toBe(true)
  expect(view.texts).toContain('ข้อมูลเมื่อ 12:00')
  expect(view.actions).toHaveLength(2)
  online = true
  expect(await balance()).toBe(0)
})

test('a saved tap still shows when the download after it fails', async () => {
  await addQuests(5, 10)
  const { actions } = await run({ family: 'medium' })
  const inner = phone
  let calls = 0
  phone = createScriptable(async (url, init) => {
    if (++calls > 1) throw new Error('offline')
    return send(init.method, new URL(url).pathname, { body: init.body && JSON.parse(init.body), headers: init.headers })
  })
  Object.assign(phone.device, inner.device)
  const view = await run({ family: 'medium', action: actions[0] })
  expect(view.texts).toEqual(expect.arrayContaining(['5', 'ได้ 5']))
  expect(rows(view.actions)[0]).toBe('next')
})

test("yesterday's quests are never shown as today's", async () => {
  await addQuests(5)
  await run({ family: 'large' })
  online = false
  at('2026-12-24T12:00:00+07:00')
  for (const family of ['medium', 'large', 'small']) {
    const view = await run({ family })
    expect(view.actions).toEqual([])
    expect(view.texts[0]).toBe('ยังโหลดภารกิจวันนี้ไม่ได้')
  }
  expect((await run({ family: 'accessoryInline' })).texts).toEqual(['เปิดดูภารกิจ'])
})

test('refreshes when the new day starts', async () => {
  await addQuests(5)
  const { dayEndsAt } = await web.board()
  vi.setSystemTime(dayEndsAt - 60_000)
  expect((await run({ family: 'medium' })).refreshAt).toBe(dayEndsAt)
})

test('small fills the jar toward the goal and only opens the web', async () => {
  const reward = await web.reward({ name: 'ชานม', price: 40 })
  await web.read('PUT', '/api/goal', { rewardId: reward.id })
  const [quest] = await addQuests(20)
  await web.complete(quest!.id)
  const view = await run({ family: 'small' })
  expect(view.texts).toEqual(['20', 'แต้ม', 'อีก 20 ถึงชานม'])
  expect(view.actions).toEqual([])
  expect(view.url).toBe('https://todo.test')
})

test('lock screen counts what is left', async () => {
  const [first] = await addQuests(5, 10)
  await web.complete(first!.id)
  expect((await run({ family: 'accessoryCircular' })).texts).toEqual(['1', 'เหลือ'])
  expect((await run({ family: 'accessoryInline' })).texts).toEqual(['เหลือ 1 ภารกิจ'])
  expect((await run({ family: 'accessoryRectangular' })).texts).toEqual(['เหลือ 1 ภารกิจ', 'ข้อ 2'])
})

test('a revoked token is explained, and the token only ever travels in the header', async () => {
  await addQuests(5)
  const token = phone.device.keychain.get('todolist-gadget-token')!
  const view = await run({ family: 'medium' })
  await run({ family: 'medium', action: view.actions[0] })
  expect(sent.every(({ url, headers }) => !url.includes(token) && headers.Authorization === `Bearer ${token}`)).toBe(true)
  expect([...phone.device.files.values()].join()).not.toContain(token)

  await web.web('DELETE', '/api/widget-token')
  phone.device.files.clear()
  expect((await run({ family: 'medium' })).texts.join()).toContain('token ใช้ไม่ได้')
})

test('links to the script and made-up actions change nothing', async () => {
  const [quest] = await addQuests(5)
  await run({ query: { action: 'complete', quest: String(quest!.id), date: '2026-12-23', attempt: '1' } })
  await run({ family: 'medium', action: 'redeem|1' })
  expect(await balance()).toBe(0)
})

test('first run takes the copied token, checks it and clears the clipboard', async () => {
  const token = phone.device.keychain.get('todolist-gadget-token')!
  phone.device.keychain.delete('todolist-gadget-token')
  phone.device.clipboard = 'a'.repeat(64)
  expect((await run({ answers: [{ choice: 0 }] })).alerts[1]).toContain('ยังเชื่อมต่อไม่ได้')
  expect(phone.device.keychain.size).toBe(0)

  phone.device.clipboard = token
  expect((await run({ answers: [{ choice: 0 }] })).alerts[1]).toContain('เชื่อมต่อแล้ว')
  expect(phone.device.keychain.get('todolist-gadget-token')).toBe(token)
  expect(phone.device.clipboard).toBe('')
})

test('home screen text is drawn in Itim, tinted, and inside the widget', async () => {
  await web.quest({ name: 'อ่านหนังสือภาษาอังกฤษก่อนนอนอย่างน้อยหนึ่งบททุกคืน', points: 500, repeat: 'daily' })
  await web.quest({ name: 'น้ำ ปี่ ฟื้น ญู (Project #1)', points: 5, repeat: 'daily' })
  for (const [family, width] of [['small', 158], ['medium', 338], ['large', 338]] as const) {
    const { all, texts } = await run({ family }, true)
    expect(texts).toEqual([])
    const drawn = all.filter(({ kind, tintColor }) => kind === 'image' && tintColor)
    expect(drawn.length).toBeGreaterThanOrEqual(2)
    for (const row of all.filter(({ action }) => action)) {
      const used = row.kids.reduce((sum, { imageSize, size, length }) => sum + ((imageSize ?? size) as { width: number } | undefined ?? { width: length ?? 0 }).width, 0)
      expect(used).toBeLessThanOrEqual(width - (family === 'medium' ? 132 : 32))
    }
  }
})

test('text with an emoji is left to iOS instead of losing a character', async () => {
  await web.quest({ name: 'วิ่ง 🏃', points: 5, repeat: 'daily' })
  expect((await run({ family: 'medium' }, true)).texts).toEqual(['วิ่ง 🏃'])
})

test('the lock screen keeps the system font', async () => {
  await addQuests(5)
  expect((await run({ family: 'accessoryRectangular' }, true)).texts).toEqual(['เหลือ 1 ภารกิจ', 'ข้อ 1'])
})

const listHeight = async (family: string) => {
  const { all } = await run({ family }, true)
  const list = all.find(({ kids }) => kids.some(({ action }) => action?.id.startsWith('complete')))!
  return list.kids.reduce((sum, { size, imageSize }) => sum + ((size ?? imageSize) as { height: number } | undefined ?? { height: 0 }).height, 0)
}

test('decoration never makes the list taller than its rows', async () => {
  await addQuests(5)
  expect(await listHeight('medium')).toBe(3 * 44)
  expect(await listHeight('large')).toBeLessThanOrEqual(6 * 44)
  await addQuests(5, 5)
  expect(await listHeight('large')).toBeLessThanOrEqual(6 * 44)
})
