const SHAPES = {
  candy: ['ลูกอม', '<path d="M7 8.700 2.800 5.800C1.700 5.100.700 5.900 1.100 7.100L2.500 12l-1.400 4.900c-.4 1.200.6 2 1.700 1.300L7 15.300a6.300 6.300 0 0 0 10 0l4.200 2.900c1.100.7 2.100-.1 1.700-1.300L21.500 12l1.400-4.900c.4-1.200-.6-2-1.700-1.300L17 8.700a6.300 6.300 0 0 0-10 0Z"/><path class="cut" d="M10.300 9c-1 2-1 4 0 6M13.700 9c1 2 1 4 0 6"/>'],
  star: ['ดาว', '<path d="M12 2.200c1 0 1.700 3.300 3 4.300 1.400 1 5.900.500 6.200 1.500.3 1-2.900 2.900-3.300 4.400-.4 1.500 1.500 5.500.700 6.200-.8.700-4.300-1.800-6.600-1.800s-5.800 2.500-6.600 1.800c-.8-.700 1.100-4.700.7-6.200C5.700 10.900 2.500 9 2.800 8c.3-1 4.800-.500 6.200-1.500 1.300-1 2-4.300 3-4.300Z"/><path class="cut" d="M9.500 11v1M14.500 11v1"/>'],
  button: ['กระดุม', '<circle cx="12" cy="12" r="10"/><circle class="cut" cx="12" cy="12" r="6.500"/><path class="cut" d="M10 10v.01M14 10v.01M10 14v.01M14 14v.01"/>'],
  leaf: ['ใบไม้', '<path d="M4 20C1 9 8 2 21 3c1 13-6 20-17 17Z"/><path class="cut" d="M6.500 17.500 15 9M10.500 13.500V9M10.500 13.500H15"/>'],
}
const PLUS = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
const CAPACITY = 48
const PER_PIECE = 5
const state = {
  shape: 'candy', balance: 185, xp: 610, price: 240, goal: 'ชาบูวันศุกร์', redeemed: false,
  quests: [
    { id: 1, name: 'รดน้ำต้นไม้ที่ระเบียง', points: 5 },
    { id: 2, name: 'วิ่งรอบสวน 3 กม.', points: 20 },
    { id: 3, name: 'ซักผ้าปูที่นอน', points: 10 },
    { id: 4, name: 'อ่านหนังสือก่อนนอน', points: 10 },
    { id: 5, name: 'ล้างจานมื้อเช้า', points: 5, done: true },
  ],
}
const $ = (selector) => document.querySelector(selector)
const esc = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const shapeMark = () => SHAPES[state.shape][1]
const icon = (size, tone = 0) => `<svg class="p${tone}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${shapeMark()}</svg>`
const pieces = () => Math.min(CAPACITY, Math.floor(state.balance / PER_PIECE))
const open = () => state.quests.filter((q) => !q.done)
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
let hide
const say = (text, visible = false) => {
  const status = $('#status')
  status.textContent = text
  status.className = visible ? 'toast' : 'vh'
  clearTimeout(hide)
  if (visible) hide = setTimeout(() => { status.className = 'vh' }, 6000)
}
const levelText = () => {
  let level = 1, left = state.xp
  while (left >= 100 + 50 * (level - 1)) { left -= 100 + 50 * (level - 1); level++ }
  return `เลเวล ${level} อีก ${100 + 50 * (level - 1) - left} ถึงเลเวล ${level + 1}`
}
const heading = () => open().length ? `วันนี้เหลือ ${open().length} อย่าง` : 'วันนี้หมดแล้ว'
const goalText = () => state.redeemed ? `${state.goal}อยู่ในกระเป๋าแล้ว`
  : state.balance >= state.price ? 'ครบแล้ว แลกได้เลย'
  : `อีก ${state.price - state.balance} ถึง<span class="keep">${state.goal}</span>`
const redeemButton = () => !state.redeemed && state.balance >= state.price
  ? `<button class="redeem" id="redeem">แลก${state.goal}</button>` : ''

function toggle(id, animate) {
  const quest = state.quests.find((q) => q.id === id)
  const delta = quest.done ? -quest.points : quest.points
  if (state.balance + delta < 0) return say(`ยกเลิกไม่ได้ ขาดอีก ${-(state.balance + delta)} แต้ม`, true)
  const origin = $(`[data-quest="${id}"] .token`)?.getBoundingClientRect()
  const before = pieces()
  quest.done = !quest.done
  state.balance += delta
  state.xp += delta
  render()
  $(`[data-quest="${id}"]`)?.focus({ preventScroll: true })
  say(quest.done ? `ได้ ${quest.points} แต้ม ตอนนี้มี ${state.balance}` : `ยกเลิกแล้ว ตอนนี้มี ${state.balance}`)
  if (delta > 0 && origin && !calm()) animate(origin, before, pieces())
}

function start({ render: draw, animate }) {
  window.render = () => { draw(); document.querySelectorAll('.widget').forEach((w) => { w.innerHTML = window.widget() }) }
  document.addEventListener('click', (event) => {
    const quest = event.target.closest('[data-quest],[data-widget-quest]')
    if (quest) return toggle(Number(quest.dataset.quest ?? quest.dataset.widgetQuest), animate)
    const shape = event.target.closest('[data-shape]')
    if (shape) { state.shape = shape.dataset.shape; options(); return render() }
    const theme = event.target.closest('[data-theme-set]')
    if (theme) { document.documentElement.dataset.theme = theme.dataset.themeSet; return options() }
    if (event.target.closest('#redeem')) {
      state.balance -= state.price; state.redeemed = true; render()
      say(`แลก${state.goal}แล้ว เหลือ ${state.balance} แต้ม`, true)
    }
  })
  document.addEventListener('submit', (event) => {
    event.preventDefault()
    const input = event.target.elements.name
    const name = input.value.trim()
    if (!name) return input.focus()
    state.quests.splice(open().length, 0, { id: Date.now(), name, points: 10 })
    render(); $('#add input').focus()
    say(`เพิ่ม${name}แล้ว 10 แต้ม`)
  })
  options(); render()
}
function options() {
  const theme = document.documentElement.dataset.theme
  $('#shapes').innerHTML = Object.entries(SHAPES).map(([key, [name, mark]]) =>
    `<button data-shape="${key}" aria-pressed="${key === state.shape}"><svg class="p0" viewBox="0 0 24 24" aria-hidden="true">${mark}</svg>${name}</button>`).join('')
  $('#themes').innerHTML = [['light', 'สว่าง'], ['dark', 'มืด']].map(([key, name]) =>
    `<button data-theme-set="${key}" aria-pressed="${key === theme}">${name}</button>`).join('')
}
const addForm = () => `<form id="add"><label><span class="vh">ชื่อภารกิจใหม่</span><input name="name" placeholder="เพิ่มภารกิจ" autocomplete="off" enterkeyhint="done"></label><button aria-label="เพิ่มภารกิจ">${PLUS}</button></form>`
const widgetRows = () => open().length
  ? open().slice(0, 3).map((q) => `<button class="w-row" data-widget-quest="${q.id}" aria-label="ทำเสร็จ ${esc(q.name)} ${q.points} แต้ม"><span class="w-ring"></span><span>${esc(q.name)}</span><span class="w-pts">${q.points}</span></button>`).join('')
  : '<p class="w-empty">วันนี้หมดแล้ว</p>'
