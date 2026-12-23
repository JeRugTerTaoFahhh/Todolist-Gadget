const ROWS = [5, 8, 7, 8, 7, 8, 5]
const SLOTS = ROWS.flatMap((count, row) => Array.from({ length: count }, (_, i) => {
  const seed = (row * 37 + i * 53) % 17
  return { x: 100 + (i - (count - 1) / 2) * 21 + seed / 8 - 1, y: 172 - row * 18 - (seed % 3) / 2, turn: seed * 21, tone: (seed + i) % 3 }
}))
const jar = (withMark) => `<svg class="jar" viewBox="0 0 200 190" aria-hidden="true">
  <path class="glass" d="M42 12v10C22 28 10 40 10 62v88c0 22 12 36 34 36h112c22 0 34-14 34-36V62c0-22-12-34-32-40V12Z"/>
  ${SLOTS.slice(0, pieces()).map((s, i) => `<g data-piece="${i}"><svg class="p${s.tone}" x="${s.x - 10.5}" y="${s.y - 10.5}" width="21" height="21" viewBox="0 0 24 24"><g transform="rotate(${s.turn} 12 12)">${shapeMark()}</g></svg></g>`).join('')}
  ${withMark && !state.redeemed ? '<path class="mark" d="M12 50h176"/>' : ''}
  <rect class="glass" x="34" y="3" width="132" height="13" rx="6.500"/></svg>`
const SIZE = { 5: 22, 10: 28, 20: 36, 40: 44 }
const TICK = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="tick" d="m5 13 4.500 4.500L19 7"/></svg>'

window.widget = () => `<div class="w-jar">${jar(true)}<b>${state.balance}</b></div><div class="w-rows">${widgetRows()}</div>`
function draw() {
  const rows = [...open(), ...state.quests.filter((q) => q.done)]
  const row = (q) => `<li><button class="quest" data-quest="${q.id}" aria-pressed="${!!q.done}" aria-label="${esc(q.name)} ${q.points} แต้ม"><span class="token">${q.done ? TICK : icon(SIZE[q.points] ?? 28)}</span><span class="name">${esc(q.name)}</span><b>${q.points}</b></button></li>`
  $('#app').innerHTML = `<header class="top"><p>พุธ 23 ธันวาคม</p><h1>${heading()}</h1></header>
  <section class="list" aria-label="ภารกิจวันนี้"><ul>${rows.filter((q) => !q.done).map(row).join('')}</ul>${addForm()}<ul>${rows.filter((q) => q.done).map(row).join('')}</ul></section>
  <section class="shelf" aria-label="แต้ม">${jar(true)}<div class="sum"><strong>${state.balance}</strong><p>แต้ม</p><p>${goalText()}</p></div>${redeemButton()}<p class="level">${levelText()}<br>7 วันล่าสุดได้ 210 แต้ม</p></section>`
}
function drop(origin, before, after) {
  const box = $('.shelf .jar').getBoundingClientRect()
  const scale = box.width / 200
  for (let i = before; i < after; i++) {
    const dx = (origin.x + origin.width / 2 - box.x) / scale - SLOTS[i].x
    const dy = (origin.y + origin.height / 2 - box.y) / scale - SLOTS[i].y
    const above = 8 - SLOTS[i].y
    $(`.shelf [data-piece="${i}"]`).animate([
      { transform: `translate(${dx}px,${dy}px)`, easing: 'cubic-bezier(.3,0,.6,1)' },
      { transform: `translate(${(100 - SLOTS[i].x) * .6}px,${above}px)`, offset: .55, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: 'none', offset: .88, easing: 'ease-out' },
      { transform: 'translateY(-5px)', offset: .94, easing: 'ease-in' },
      { transform: 'none' },
    ], { duration: 720, delay: (i - before) * 70, fill: 'backwards' })
  }
}
start({ render: draw, animate: drop })
