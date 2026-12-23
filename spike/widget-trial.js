// Todolist-Gadget: ตัวทดลองเฟส 1
// ช่อง Parameter ของ widget: ว่าง = ปุ่มใน widget, link = แตะแล้วเปิด Scriptable

const startedAt = Date.now()
const KEY_URL = 'todolist-gadget-trial-url'
const KEY_TOKEN = 'todolist-gadget-trial-token'
const files = FileManager.local()
const CACHE = files.joinPath(files.documentsDirectory(), 'todolist-gadget-trial.json')
const UNDO_WINDOW = 5 * 60 * 1000
const REFRESH = 15 * 60 * 1000
// ข้อที่เพิ่งเสร็จค้างที่เดิมก่อน ถ้ารายการเลื่อนทันที การแตะซ้ำจะโดนข้อถัดไป
const SETTLE = 60 * 1000
const REPEAT_TAP = 3 * 1000

const ground = Color.dynamic(new Color('#eef5f2'), new Color('#142b25'))
const ink = Color.dynamic(new Color('#14332c'), new Color('#e6f3ee'))
const quiet = Color.dynamic(new Color('#456059'), new Color('#a9c5bb'))

const clock = (time) => {
  const format = new DateFormatter()
  format.dateFormat = 'HH:mm:ss'
  return format.string(new Date(time))
}
const readCache = () => files.fileExists(CACHE) ? JSON.parse(files.readString(CACHE)) : {}
const writeCache = (change) => files.writeString(CACHE, JSON.stringify({ ...readCache(), ...change }))

async function api(method, path, body, headers = {}) {
  if (!Keychain.contains(KEY_URL) || !Keychain.contains(KEY_TOKEN)) throw new Error('ยังไม่ได้ตั้งค่า')
  const request = new Request(Keychain.get(KEY_URL) + path)
  request.method = method
  request.timeoutInterval = 10
  request.headers = { Authorization: `Bearer ${Keychain.get(KEY_TOKEN)}`, 'Content-Type': 'application/json', ...headers }
  if (body) request.body = JSON.stringify(body)
  let reply
  try {
    reply = await request.loadJSON()
  } catch (error) {
    console.error(error)
    throw new Error('ต่อเซิร์ฟเวอร์ไม่ได้')
  }
  if (request.response.statusCode >= 400) throw new Error(reply.message)
  return reply
}

function settledRecent() {
  const { recent } = readCache()
  return recent && Date.now() - recent.at < SETTLE ? recent : { ids: [], at: 0 }
}

const parseOccurrence = (questId, occurrenceDate, attempt) =>
  ({ questId: Number(questId), occurrenceDate, attempt: Number(attempt) })

function complete(occurrence, mode) {
  const key = `${occurrence.questId}:${occurrence.occurrenceDate}:${occurrence.attempt}`
  return api('POST', '/api/widget/complete', { ...occurrence, mode, startedAt }, { 'Idempotency-Key': key })
}
const undo = (occurrence) => api('POST', '/api/widget/undo', occurrence)

async function handleWidgetAction(id) {
  if (id === 'next') {
    if (Date.now() - settledRecent().at > REPEAT_TAP) writeCache({ recent: null })
    return
  }
  const [kind, ...parts] = id.split('|')
  const occurrence = parseOccurrence(...parts)
  try {
    if (kind === 'complete') {
      const result = await complete(occurrence, 'action')
      const ids = [...new Set([...settledRecent().ids, occurrence.questId])]
      writeCache({ notice: { text: `ได้ ${result.points}`, at: Date.now(), occurrence }, recent: { ids, at: Date.now() } })
    } else if (kind === 'undo') {
      await undo(occurrence)
      writeCache({ notice: { text: 'ยกเลิกแล้ว', at: Date.now() } })
    }
  } catch (error) {
    writeCache({ notice: { text: `${kind === 'undo' ? 'ยังไม่ยกเลิก' : 'ยังไม่บันทึก'} ${error.message}`, at: Date.now(), failed: true } })
  }
}

async function loadSummary(mode) {
  try {
    const summary = await api('GET', `/api/widget/summary?from=${mode}`)
    writeCache({ summary })
    return { summary, stale: null }
  } catch (error) {
    return { summary: readCache().summary, stale: error.message }
  }
}

function addText(parent, text, size, { bold = false, color = ink, lines = 1 } = {}) {
  const element = parent.addText(text)
  element.font = bold ? Font.semiboldSystemFont(size) : Font.systemFont(size)
  element.textColor = color
  element.lineLimit = lines
  element.minimumScaleFactor = 0.8
  return element
}

function runLink(quest, date) {
  const base = URLScheme.forRunningScript()
  const query = `action=complete&quest=${quest.id}&date=${date}&attempt=${quest.attempt}`
  return `${base}${base.includes('?') ? '&' : '?'}${query}`
}

function addSide(parent, { summary, stale }, notice, mode) {
  const side = parent.addStack()
  side.layoutVertically()
  side.size = new Size(92, 0)
  addText(side, String(summary.balance), 30, { bold: true })
  addText(side, 'แต้ม', 13, { color: quiet })
  side.addSpacer()
  if (notice) addText(side, notice.text, 13, { bold: true, lines: 3 })
  if (notice?.occurrence && mode === 'action') {
    const { questId, occurrenceDate, attempt } = notice.occurrence
    const button = side.addStack()
    button.size = new Size(92, 44)
    button.centerAlignContent()
    addText(button, 'ยกเลิก', 14, { bold: true })
    button.addSpacer()
    button.setAction('ยกเลิกรายการล่าสุด', { id: `undo|${questId}|${occurrenceDate}|${attempt}` })
  }
  addText(side, stale ? `ข้อมูลเก่า ${clock(summary.updatedAt)}` : clock(summary.updatedAt), 11, { color: quiet, lines: 2 })
}

function addQuest(list, quest, date, mode) {
  const row = list.addStack()
  row.size = new Size(0, 44)
  row.centerAlignContent()
  const ring = row.addImage(SFSymbol.named(quest.done ? 'checkmark.circle.fill' : 'circle').image)
  ring.imageSize = new Size(20, 20)
  ring.tintColor = quiet
  row.addSpacer(9)
  addText(row, quest.name, 15, { color: quest.done ? quiet : ink })
  row.addSpacer()
  addText(row, String(quest.points), 15, { color: quiet })
  if (quest.done) row.setAction(`${quest.name} เสร็จแล้ว แตะเพื่อดูข้อถัดไป`, { id: 'next' })
  else if (mode === 'link') row.url = runLink(quest, date)
  else row.setAction(`ทำเสร็จ ${quest.name} ${quest.points} แต้ม`, { id: `complete|${quest.id}|${date}|${quest.attempt}` })
}

function buildWidget(loaded, mode, family) {
  const widget = new ListWidget()
  widget.backgroundColor = ground
  widget.setPadding(12, 14, 12, 14)
  const now = Date.now()
  const { summary, stale } = loaded
  if (!summary || now >= summary.dayEndsAt) {
    addText(widget, stale === 'ยังไม่ได้ตั้งค่า' ? 'เปิด Scriptable แล้วรันตัวนี้เพื่อตั้งค่า' : `ยังโหลดภารกิจวันนี้ไม่ได้ ${stale ?? ''}`, 15, { lines: 4 })
    widget.refreshAfterDate = new Date(now + REFRESH)
    return widget
  }
  const recent = settledRecent()
  widget.refreshAfterDate = new Date(Math.min(now + (recent.ids.length ? SETTLE : REFRESH), summary.dayEndsAt))
  const { notice } = readCache()
  const body = widget.addStack()
  addSide(body, loaded, notice && now - notice.at < UNDO_WINDOW ? notice : null, mode)
  body.addSpacer(12)
  const list = body.addStack()
  list.layoutVertically()
  const shown = summary.quests.filter((quest) => !quest.done || recent.ids.includes(quest.id))
  if (!shown.length) addText(list, 'วันนี้หมดแล้ว', 17, { bold: true })
  shown.slice(0, family === 'large' ? 6 : 3).forEach((quest) => addQuest(list, quest, summary.occurrenceDate, mode))
  list.addSpacer()
  return widget
}

async function tell(title, message, actions = []) {
  const alert = new Alert()
  alert.title = title
  alert.message = message
  actions.forEach((action) => alert.addAction(action))
  alert.addCancelAction(actions.length ? 'ปิด' : 'ตกลง')
  return alert.presentAlert()
}

async function completeFromLink({ quest, date, attempt }) {
  const occurrence = parseOccurrence(quest, date, attempt)
  try {
    const result = await complete(occurrence, 'link')
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
    const choice = await tell(
      result.repeated ? 'บันทึกไว้แล้ว' : `ได้ ${result.points} แต้ม`,
      `ตอนนี้มี ${result.balance} แต้ม\nscript เริ่มจนบันทึก ${seconds} วินาที`,
      ['ยกเลิกรายการนี้'],
    )
    if (choice === 0) {
      const undone = await undo(occurrence)
      await tell('ยกเลิกแล้ว', `ตอนนี้มี ${undone.balance} แต้ม`)
    }
  } catch (error) {
    await tell('ไม่สำเร็จ', error.message)
  }
}

async function setUp() {
  const alert = new Alert()
  alert.title = 'ตั้งค่า'
  alert.message = 'URL ที่ขึ้นต้นด้วย https:// และ token'
  alert.addTextField('https://', Keychain.contains(KEY_URL) ? Keychain.get(KEY_URL) : '')
  alert.addSecureTextField('token', '')
  alert.addAction('บันทึก')
  alert.addCancelAction('ปิด')
  if (await alert.presentAlert() !== 0) return
  const url = alert.textFieldValue(0).trim().replace(/\/+$/, '')
  const token = alert.textFieldValue(1).trim()
  if (!/^https:\/\/[^/]+$/.test(url) || !token) return tell('ยังไม่บันทึก', 'ต้องใส่ทั้ง URL และ token')
  Keychain.set(KEY_URL, url)
  Keychain.set(KEY_TOKEN, token)
  const summary = await api('GET', '/api/widget/summary')
  await tell('เชื่อมต่อได้แล้ว', `มีภารกิจทดสอบ ${summary.quests.length} ข้อ`)
}

async function showReport() {
  const { completions } = await api('GET', '/api/trial/report')
  const seconds = (ms) => ms === null ? 'ยังไม่มี' : `${(ms / 1000).toFixed(1)} วิ`
  const lines = completions.map((c) =>
    `${clock(c.at)} ${c.mode === 'link' ? 'ลิงก์' : 'ปุ่ม'} ${c.name}\nบันทึก ${seconds(c.scriptToSavedMs)} widget โหลดใหม่ ${seconds(c.nextWidgetLoadMs)}`)
  if (await tell('ผลทดลอง', lines.join('\n\n') || 'ยังไม่มีรายการ', ['คัดลอก']) === 0) Pasteboard.copy(lines.join('\n\n'))
}

async function showMenu() {
  const menu = new Alert()
  menu.title = 'Todolist-Gadget ทดลอง'
  ;['ตั้งค่า', 'ดูตัวอย่าง Medium', 'ดูตัวอย่าง Large', 'ผลทดลอง'].forEach((name) => menu.addAction(name))
  menu.addDestructiveAction('ล้างแต้มทดลอง')
  menu.addCancelAction('ปิด')
  const choice = await menu.presentSheet()
  try {
    if (choice === 0) await setUp()
    if (choice === 1) await buildWidget(await loadSummary('preview'), 'action', 'medium').presentMedium()
    if (choice === 2) await buildWidget(await loadSummary('preview'), 'action', 'large').presentLarge()
    if (choice === 3) await showReport()
    if (choice === 4) {
      await api('POST', '/api/trial/reset')
      writeCache({ notice: null, recent: null })
      await tell('ล้างแล้ว', 'แต้มกลับเป็น 0')
    }
  } catch (error) {
    await tell('ไม่สำเร็จ', error.message)
  }
}

if (config.runsInWidget) {
  const mode = String(args.widgetParameter ?? '').trim().toLowerCase() === 'link' ? 'link' : 'action'
  if (args.widgetAction?.id) await handleWidgetAction(args.widgetAction.id)
  Script.setWidget(buildWidget(await loadSummary(mode), mode, config.widgetFamily))
} else if (args.queryParameters.action === 'complete') {
  await completeFromLink(args.queryParameters)
} else {
  await showMenu()
}
Script.complete()
