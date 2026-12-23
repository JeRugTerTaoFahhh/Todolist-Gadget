// Todolist-Gadget widget สำหรับ Scriptable
// คัดลอกจากหน้า "Widget บน iPhone" ในเว็บ ซึ่งจะใส่ที่อยู่เซิร์ฟเวอร์ให้
const SERVER = ''

const TOKEN_KEY = 'todolist-gadget-token'
const MINUTE = 60 * 1000
const REFRESH = 15 * MINUTE
const UNDO_WINDOW = 5 * MINUTE
// A finished row keeps its place for a while: when rows moved up at once, a second tap finished the next quest.
const SETTLE = MINUTE
const REPEAT_TAP = 3 * 1000
const ROW = 44
// The jar is laid out like web/Jar.tsx: pieces per row from the bottom, 48 when the goal is reached.
const CAPACITY = [5, 8, 7, 8, 7, 8, 5]

// The same drawings as web/art.tsx, as absolute M, L, C and Z commands in a 24 by 24 box.
const SHAPES = {
  candy: {
    body: 'M7 8.7L2.8 5.8C1.7 5.1 0.7 5.9 1.1 7.1L2.5 12L1.1 16.9C0.7 18.1 1.7 18.9 2.8 18.2L7 15.3C8.19 16.86 10.04 17.77 12 17.77C13.96 17.77 15.81 16.86 17 15.3L21.2 18.2C22.3 18.9 23.3 18.1 22.9 16.9L21.5 12L22.9 7.1C23.3 5.9 22.3 5.1 21.2 5.8L17 8.7C15.81 7.14 13.96 6.23 12 6.23C10.04 6.23 8.19 7.14 7 8.7Z',
    lines: 'M10.3 9C9.3 11 9.3 13 10.3 15M13.7 9C14.7 11 14.7 13 13.7 15',
  },
  star: {
    body: 'M12 2.2C13 2.2 13.7 5.5 15 6.5C16.4 7.5 20.9 7 21.2 8C21.5 9 18.3 10.9 17.9 12.4C17.5 13.9 19.4 17.9 18.6 18.6C17.8 19.3 14.3 16.8 12 16.8C9.7 16.8 6.2 19.3 5.4 18.6C4.6 17.9 6.5 13.9 6.1 12.4C5.7 10.9 2.5 9 2.8 8C3.1 7 7.6 7.5 9 6.5C10.3 5.5 11 2.2 12 2.2Z',
    lines: 'M9.5 11L9.5 12M14.5 11L14.5 12',
  },
  button: {
    body: 'M2 12C2 6.48 6.48 2 12 2C17.52 2 22 6.48 22 12C22 17.52 17.52 22 12 22C6.48 22 2 17.52 2 12Z',
    lines: 'M5.5 12C5.5 8.41 8.41 5.5 12 5.5C15.59 5.5 18.5 8.41 18.5 12C18.5 15.59 15.59 18.5 12 18.5C8.41 18.5 5.5 15.59 5.5 12ZM9.5 10C9.5 9.72 9.72 9.5 10 9.5C10.28 9.5 10.5 9.72 10.5 10C10.5 10.28 10.28 10.5 10 10.5C9.72 10.5 9.5 10.28 9.5 10ZM13.5 10C13.5 9.72 13.72 9.5 14 9.5C14.28 9.5 14.5 9.72 14.5 10C14.5 10.28 14.28 10.5 14 10.5C13.72 10.5 13.5 10.28 13.5 10ZM9.5 14C9.5 13.72 9.72 13.5 10 13.5C10.28 13.5 10.5 13.72 10.5 14C10.5 14.28 10.28 14.5 10 14.5C9.72 14.5 9.5 14.28 9.5 14ZM13.5 14C13.5 13.72 13.72 13.5 14 13.5C14.28 13.5 14.5 13.72 14.5 14C14.5 14.28 14.28 14.5 14 14.5C13.72 14.5 13.5 14.28 13.5 14Z',
  },
  leaf: {
    body: 'M4 20C1 9 8 2 21 3C22 16 15 23 4 20Z',
    lines: 'M6.5 17.5L15 9M10.5 13.5L10.5 9M10.5 13.5L15 13.5',
  },
}
const JAR = 'M42 12L42 22C22 28 10 40 10 62L10 150C10 172 22 186 44 186L156 186C178 186 190 172 190 150L190 62C190 40 178 28 158 22L158 12Z'

const files = FileManager.local()
const CACHE = files.joinPath(files.documentsDirectory(), 'todolist-gadget.json')
const readCache = () => files.fileExists(CACHE) ? JSON.parse(files.readString(CACHE)) : {}
const writeCache = (change) => files.writeString(CACHE, JSON.stringify({ ...readCache(), ...change }))

function clock(time) {
  const format = new DateFormatter()
  format.dateFormat = 'HH:mm'
  return format.string(new Date(time))
}
const number = (value) => String(value).replace(/\B(?=(\d{3})+$)/g, ',')

async function api(method, path, body, headers = {}) {
  if (!SERVER) throw new Error('คัดลอก script ใหม่จากหน้า "Widget บน iPhone" ในเว็บ')
  if (!Keychain.contains(TOKEN_KEY)) throw new Error('เปิด Scriptable แล้วรัน script นี้เพื่อใส่ token')
  const request = new Request(SERVER + path)
  request.method = method
  request.timeoutInterval = 10
  request.headers = { Authorization: `Bearer ${Keychain.get(TOKEN_KEY)}`, 'Content-Type': 'application/json', ...headers }
  if (body) request.body = JSON.stringify(body)
  let reply
  try {
    reply = await request.loadJSON()
  } catch (error) {
    throw new Error('ต่อเซิร์ฟเวอร์ไม่ได้', { cause: error })
  }
  if (request.response.statusCode >= 400) throw new Error(reply.message)
  return reply
}

function recentlyDone() {
  const { recent } = readCache()
  return recent && Date.now() - recent.at < SETTLE ? recent : { ids: [], at: 0 }
}

/** Uses what the server answered, so the row is right even when the next download fails. */
function patchSummary(match, change, balance) {
  const { summary } = readCache()
  if (!summary) return
  writeCache({ summary: { ...summary, balance, quests: summary.quests.map((quest) => match(quest) ? { ...quest, ...change(quest) } : quest) } })
}

async function complete(questId, occurrenceDate, attempt) {
  const done = await api('POST', '/api/widget/complete', { questId, occurrenceDate, attempt }, {
    'Idempotency-Key': `quest:${questId}:${occurrenceDate}:${attempt}`,
  })
  const { completionId } = done
  patchSummary((quest) => quest.questId === questId, () => ({ done: true, completionId, attempt }), done.balance)
  writeCache({
    notice: { text: `ได้ ${done.points}`, at: Date.now(), completionId },
    recent: { ids: [...new Set([...recentlyDone().ids, questId])], at: Date.now() },
  })
}

async function undo(completionId) {
  const { balance } = await api('POST', '/api/widget/undo', { completionId })
  patchSummary((quest) => quest.completionId === completionId, ({ attempt }) => ({ done: false, completionId: null, attempt: attempt + 1 }), balance)
  writeCache({ notice: { text: 'ยกเลิกแล้ว', at: Date.now() } })
}

async function handleAction(id) {
  const [kind, ...values] = id.split('|')
  if (kind === 'next') {
    if (Date.now() - recentlyDone().at > REPEAT_TAP) writeCache({ recent: null })
    return
  }
  try {
    if (kind === 'complete') await complete(Number(values[0]), values[1], Number(values[2]))
    if (kind === 'undo') await undo(Number(values[0]))
  } catch (error) {
    writeCache({ notice: { text: `${kind === 'undo' ? 'ยังไม่ยกเลิก' : 'ยังไม่บันทึก'} ${error.message}`, at: Date.now(), failed: true } })
  }
}

async function loadSummary() {
  try {
    const summary = await api('GET', '/api/widget/summary')
    writeCache({ summary })
    return { summary, problem: null }
  } catch (error) {
    return { summary: readCache().summary, problem: error.message }
  }
}

function trace(commands, scale, place = (x, y) => [x, y]) {
  const path = new Path()
  for (const [, command, list] of commands.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const values = list.trim().split(/\s+/).map(Number)
    const points = []
    for (let i = 0; i + 1 < values.length; i += 2) {
      const [x, y] = place(values[i], values[i + 1])
      points.push(new Point(x * scale, y * scale))
    }
    if (command === 'M') path.move(points[0])
    if (command === 'L') path.addLine(points[0])
    if (command === 'C') path.addCurve(points[2], points[0], points[1])
    if (command === 'Z') path.closeSubpath()
  }
  return path
}

function canvas(width, height) {
  const context = new DrawContext()
  context.size = new Size(width, height)
  context.opaque = false
  context.respectScreenScale = true
  return context
}

const inset = (x, y) => [x + 1, y + 1]

function pieceImage(item, size) {
  const context = canvas(size, size)
  const scale = size / 26
  context.setStrokeColor(Color.white())
  context.setLineWidth(1.8 * scale)
  for (const commands of [SHAPES[item].body, SHAPES[item].lines]) {
    context.addPath(trace(commands, scale, inset))
    context.strokePath()
  }
  return context.getImage()
}

/** A drawn image cannot follow light and dark, so its colors are ones that show on both grounds. */
function jarImage({ balance, goal, appearance, imageColors }, width) {
  const scale = width / 200
  const context = canvas(width, 190 * scale)
  const total = CAPACITY.reduce((sum, count) => sum + count, 0)
  const full = goal ? goal.progress * total : balance / 5
  let left = balance > 0 ? Math.max(1, Math.min(total, Math.floor(full))) : 0
  const tones = [imageColors.accent, imageColors.tint1, imageColors.tint2].map((hex) => new Color(hex))

  CAPACITY.forEach((count, row) => {
    for (let i = 0; i < count && left > 0; i++, left--) {
      const seed = (row * 37 + i * 53) % 17
      const turn = seed * 21 * Math.PI / 180
      const centerX = 100 + (i - (count - 1) / 2) * 21 + seed / 8 - 1
      const centerY = 172 - row * 18 - (seed % 3) / 2
      const place = (x, y) => [
        centerX + ((x - 12) * Math.cos(turn) - (y - 12) * Math.sin(turn)) * 0.875,
        centerY + ((x - 12) * Math.sin(turn) + (y - 12) * Math.cos(turn)) * 0.875,
      ]
      context.addPath(trace(SHAPES[appearance.item].body, scale, place))
      context.setFillColor(tones[(i * 2 + row) % 3])
      context.fillPath()
    }
  })

  context.setStrokeColor(new Color(imageColors.line))
  context.setFillColor(new Color(imageColors.line))
  context.setLineWidth(4 * scale)
  context.addPath(trace(JAR, scale))
  context.strokePath()
  const lid = new Path()
  lid.addRoundedRect(new Rect(34 * scale, 3 * scale, 132 * scale, 13 * scale), 6.5 * scale, 6.5 * scale)
  context.addPath(lid)
  context.strokePath()
  if (goal) for (let x = 18; x < 184; x += 12) context.fillRect(new Rect(x * scale, 49 * scale, 6 * scale, 2.5 * scale))
  return context.getImage()
}

function palette({ colors, appearance: { mode } }) {
  return (name) => mode === 'system'
    ? Color.dynamic(new Color(colors.light[name]), new Color(colors.dark[name]))
    : new Color(colors[mode][name])
}

function addText(parent, text, size, { bold = false, color, lines = 1 } = {}) {
  const element = parent.addText(text)
  element.font = bold ? Font.boldRoundedSystemFont(size) : Font.mediumRoundedSystemFont(size)
  if (color) element.textColor = color
  element.lineLimit = lines
  element.minimumScaleFactor = 0.7
  return element
}

function addJar(parent, summary, width) {
  const image = parent.addImage(jarImage(summary, width))
  image.imageSize = new Size(width, width * 0.95)
  return image
}

function addBalance(parent, { balance, appearance }, size, color) {
  const line = parent.addStack()
  line.bottomAlignContent()
  addText(line, number(balance), size, { bold: true, color: color('ink') })
  line.addSpacer(4)
  addText(line, appearance.unit, 12, { color: color('quiet') })
}

const goalText = ({ goal }, withName) => {
  if (!goal) return ''
  if (goal.remaining === 0) return withName ? `แลก${goal.name}ได้แล้ว` : 'แลกได้แล้ว'
  return `อีก ${number(goal.remaining)}${withName ? ` ถึง${goal.name}` : ''}`
}
const staleText = (summary) => `ข้อมูลเมื่อ ${clock(summary.updatedAt)}`

function currentNotice() {
  const { notice } = readCache()
  return notice && Date.now() - notice.at < UNDO_WINDOW ? notice : null
}

/** One slot that says the most useful thing: what just happened, then that data is old, then the goal. */
function addStatus(parent, { summary, problem }, color, withName) {
  const notice = currentNotice()
  if (notice?.completionId) {
    const button = parent.addStack()
    button.size = new Size(92, ROW)
    button.layoutVertically()
    button.addSpacer()
    addText(button, notice.text, 13, { bold: true, color: color('ink') })
    addText(button, 'แตะเพื่อยกเลิก', 12, { color: color('accentText') })
    button.addSpacer()
    button.setAction('ยกเลิกรายการล่าสุด', { id: `undo|${notice.completionId}` })
    return
  }
  if (notice) addText(parent, notice.text, 12, { bold: true, color: color('ink'), lines: 3 })
  if (problem) addText(parent, staleText(summary), 12, { color: color('quiet') })
  else if (!notice && summary.goal) addText(parent, goalText(summary, withName), 12, { color: color('quiet'), lines: withName ? 2 : 1 })
}

function addQuest(list, quest, { appearance }, icon, color, height) {
  const row = list.addStack()
  row.size = new Size(0, height)
  row.centerAlignContent()
  const mark = row.addImage(quest.done ? SFSymbol.named('checkmark').image : icon)
  mark.imageSize = quest.done ? new Size(16, 16) : new Size(22, 22)
  mark.tintColor = color(quest.done ? 'quiet' : 'accentText')
  row.addSpacer(quest.done ? 14 : 8)
  addText(row, quest.name, 16, { color: color(quest.done ? 'quiet' : 'ink') })
  row.addSpacer()
  // A fixed width, or a long name squeezes the number until it is cut.
  const points = row.addStack()
  points.size = new Size(String(quest.points).length * 10 + 6, 0)
  points.addSpacer()
  addText(points, String(quest.points), 16, { color: color('quiet') })
  if (quest.done) row.setAction(`${quest.name} เสร็จแล้ว แตะเพื่อดูข้อถัดไป`, { id: 'next' })
  else row.setAction(`ทำเสร็จ ${quest.name} ${quest.points} ${appearance.unit}`, { id: `complete|${quest.questId}|${quest.occurrenceDate}|${quest.attempt}` })
}

function addQuests(parent, summary, most, color, height = ROW) {
  const { ids } = recentlyDone()
  const shown = summary.quests.filter((quest) => !quest.done || ids.includes(quest.questId))
  const list = parent.addStack()
  list.layoutVertically()
  if (shown.length === 0) {
    list.addSpacer()
    addText(list, summary.quests.length ? 'วันนี้หมดแล้ว' : 'วันนี้ยังว่าง', 18, { bold: true, color: color('ink') })
    if (!summary.quests.length) addText(list, 'แตะเพื่อเพิ่มภารกิจในเว็บ', 13, { color: color('quiet') })
    list.addSpacer()
    const width = list.addStack()
    width.addSpacer()
    return
  }
  const icon = pieceImage(summary.appearance.item, 22)
  shown.slice(0, most).forEach((quest) => addQuest(list, quest, summary, icon, color, height))
  list.addSpacer()
}

function buildSmall(widget, loaded, color) {
  const { summary, problem } = loaded
  widget.setPadding(12, 14, 12, 14)
  addJar(widget, summary, 72)
  widget.addSpacer()
  addBalance(widget, summary, 26, color)
  const text = problem ? staleText(summary) : goalText(summary, true)
  if (text) addText(widget, text, 12, { color: color('quiet') })
}

function buildMedium(widget, loaded, color) {
  const { summary } = loaded
  widget.setPadding(8, 14, 8, 14)
  const body = widget.addStack()
  const side = body.addStack()
  side.size = new Size(92, 0)
  side.layoutVertically()
  side.addSpacer()
  addJar(side, summary, currentNotice() ? 54 : 78)
  side.addSpacer(4)
  addBalance(side, summary, 22, color)
  addStatus(side, loaded, color, false)
  side.addSpacer()
  body.addSpacer(12)
  addQuests(body, summary, 3, color)
}

function buildLarge(widget, loaded, color) {
  const { summary } = loaded
  widget.setPadding(10, 16, 10, 16)
  const short = Device.screenSize().height < 700
  addQuests(widget, summary, short ? 5 : 6, color, summary.appearance.density === 'airy' && !short && summary.quests.length < 6 ? 50 : ROW)
  widget.addSpacer()
  const shelf = widget.addStack()
  shelf.centerAlignContent()
  addJar(shelf, summary, 60)
  shelf.addSpacer(12)
  const sum = shelf.addStack()
  sum.layoutVertically()
  addBalance(sum, summary, 24, color)
  const { level, appearance } = summary
  if (appearance.showLevel) addText(sum, `เลเวล ${level.level} อีก ${number(level.needed - level.current)}`, 12, { color: color('quiet') })
  shelf.addSpacer()
  const status = shelf.addStack()
  status.layoutVertically()
  status.size = new Size(112, 0)
  addStatus(status, loaded, color, true)
}

function buildLockScreen(widget, { summary }, family) {
  const today = summary && Date.now() < summary.dayEndsAt
  const open = today ? summary.quests.filter((quest) => !quest.done) : []
  if (family === 'accessoryInline') {
    addText(widget, !today ? 'เปิดดูภารกิจ' : open.length ? `เหลือ ${open.length} ภารกิจ` : 'วันนี้หมดแล้ว', 14)
    return
  }
  if (family === 'accessoryCircular') {
    widget.addAccessoryWidgetBackground = true
    const count = addText(widget, today ? String(open.length) : '–', 24, { bold: true })
    count.centerAlignText()
    addText(widget, 'เหลือ', 11).centerAlignText()
    return
  }
  addText(widget, !today ? 'แตะเพื่อเปิดดู' : open.length ? `เหลือ ${open.length} ภารกิจ` : 'วันนี้หมดแล้ว', 15, { bold: true })
  open.slice(0, 2).forEach((quest) => addText(widget, quest.name, 13))
}

/** For the first run, before the server has sent a theme. */
const PLAIN = {
  ground: Color.dynamic(new Color('#ffffff'), new Color('#1c1c1e')),
  ink: Color.dynamic(new Color('#000000'), new Color('#ffffff')),
  quiet: Color.dynamic(new Color('#595959'), new Color('#b3b3b3')),
}
const BUILDERS = { small: buildSmall, medium: buildMedium }

function buildWidget(loaded, family) {
  const widget = new ListWidget()
  const now = Date.now()
  const { summary, problem } = loaded
  if (SERVER) widget.url = SERVER
  if (family.startsWith('accessory')) {
    buildLockScreen(widget, loaded, family)
  } else if (!summary || now >= summary.dayEndsAt) {
    // Yesterday's quests must never pass for today's.
    const color = summary ? palette(summary) : (name) => PLAIN[name]
    widget.backgroundColor = color('ground')
    addText(widget, 'ยังโหลดภารกิจวันนี้ไม่ได้', 15, { bold: true, color: color('ink'), lines: 2 })
    addText(widget, problem ?? 'เวลาในเครื่องไม่ตรงกับเซิร์ฟเวอร์', 13, { color: color('quiet'), lines: 4 })
  } else {
    const color = palette(summary)
    widget.backgroundColor = color('ground')
    ;(BUILDERS[family] ?? buildLarge)(widget, loaded, color)
  }
  const wait = recentlyDone().ids.length ? SETTLE : REFRESH
  const newDay = summary && summary.dayEndsAt > now ? summary.dayEndsAt : Infinity
  widget.refreshAfterDate = new Date(Math.min(now + wait, newDay))
  return widget
}

async function tell(title, message) {
  const alert = new Alert()
  alert.title = title
  alert.message = message
  alert.addCancelAction('ตกลง')
  await alert.presentAlert()
}

const looksRight = (text) => /^[0-9a-f]{64}$/.test(text)

async function askForToken() {
  const copied = (Pasteboard.paste() ?? '').trim()
  const alert = new Alert()
  alert.title = 'ใส่ token'
  alert.message = 'คัดลอกจากหน้า "Widget บน iPhone" ในเว็บ'
  alert.addSecureTextField('token', looksRight(copied) ? copied : '')
  alert.addAction('เชื่อมต่อ')
  alert.addCancelAction('ยังก่อน')
  if (await alert.presentAlert() !== 0) return
  const token = alert.textFieldValue(0).trim()
  if (!looksRight(token)) return tell('token ไม่ครบ', 'ต้องมี 64 ตัว คัดลอกจากเว็บแล้วลองใหม่')
  const previous = Keychain.contains(TOKEN_KEY) ? Keychain.get(TOKEN_KEY) : null
  Keychain.set(TOKEN_KEY, token)
  const { problem } = await loadSummary()
  if (problem) {
    if (previous) Keychain.set(TOKEN_KEY, previous)
    else Keychain.remove(TOKEN_KEY)
    return tell('ยังเชื่อมต่อไม่ได้', problem)
  }
  if (copied === token) Pasteboard.copy('')
  await tell('เชื่อมต่อแล้ว', 'เพิ่ม widget ของ Scriptable บนหน้าจอโฮม แล้วเลือก script นี้')
}

async function showMenu() {
  const previews = [
    ['Small', 'small', 'presentSmall'], ['Medium', 'medium', 'presentMedium'], ['Large', 'large', 'presentLarge'],
    ['หน้าจอล็อก', 'accessoryRectangular', 'presentAccessoryRectangular'],
  ]
  const menu = new Alert()
  menu.title = 'Todolist-Gadget'
  for (const [name] of previews) menu.addAction(`ดูตัวอย่าง ${name}`)
  menu.addAction('เปลี่ยน token')
  menu.addCancelAction('ปิด')
  const choice = await menu.presentSheet()
  if (choice === previews.length) return askForToken()
  const preview = previews[choice]
  if (preview) await buildWidget(await loadSummary(), preview[1])[preview[2]]()
}

if (config.runsInWidget) {
  if (args.widgetAction?.id) await handleAction(args.widgetAction.id)
  Script.setWidget(buildWidget(await loadSummary(), config.widgetFamily))
} else if (!SERVER) {
  await tell('ยังใช้ไม่ได้', 'คัดลอก script ใหม่จากหน้า "Widget บน iPhone" ในเว็บ')
} else if (Keychain.contains(TOKEN_KEY)) {
  await showMenu()
} else {
  await askForToken()
}
Script.complete()
