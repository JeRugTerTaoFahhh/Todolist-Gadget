const perforated = (w, h, nx, ny) => {
  const sx = w / nx, sy = h / ny
  const bite = (dx, dy) => `l${dx * .22} ${dy * .22}a${Math.abs(dx + dy) * .28} ${Math.abs(dx + dy) * .28} 0 0 0 ${dx * .56} ${dy * .56}l${dx * .22} ${dy * .22}`
  return `M0 0${bite(sx, 0).repeat(nx)}${bite(0, sy).repeat(ny)}${bite(-sx, 0).repeat(nx)}${bite(0, -sy).repeat(ny)}Z`
}
const PAPER = `<svg class="paper" viewBox="0 0 58 68" aria-hidden="true"><path d="${perforated(58, 68, 6, 7)}"/></svg>`
const slots = (columns) => {
  const rows = CAPACITY / columns
  return `<svg class="slots" viewBox="0 0 ${columns * 27 - 3} ${rows * 27 - 3}" aria-hidden="true">${Array.from({ length: CAPACITY }, (_, i) => {
    const x = (i % columns) * 27, y = Math.floor(i / columns) * 27
    return i < pieces()
      ? `<g data-piece="${i}"><svg class="p0" x="${x}" y="${y}" width="24" height="24" viewBox="0 0 24 24">${shapeMark()}</svg></g>`
      : `<rect class="slot" x="${x + 1}" y="${y + 1}" width="22" height="22" rx="2"/>`
  }).join('')}</svg>`
}
window.widget = () => `<div class="w-rows">${widgetRows()}</div><div class="w-sheet">${slots(8)}<b>${state.balance} แต้ม</b></div>`
function draw() {
  const row = (q) => `<li><button class="quest" data-quest="${q.id}" aria-pressed="${!!q.done}" aria-label="${esc(q.name)} ${q.points} แต้ม"><span class="token">${q.done ? '' : PAPER + icon(30)}<b>${q.points}</b></span><span class="name">${esc(q.name)}</span></button></li>`
  $('#app').innerHTML = `<header class="top"><h1>${heading()}</h1><p>มี ${state.balance} แต้ม ${goalText()}</p></header>
  <section class="list" aria-label="ภารกิจวันนี้"><ul>${open().map(row).join('')}</ul>${addForm()}<ul>${state.quests.filter((q) => q.done).map(row).join('')}</ul></section>
  <div class="sheet">${slots(3)}</div>
  <footer class="foot">${redeemButton()}<p>${levelText()}</p><p>7 วันล่าสุดได้ 210 แต้ม</p></footer>`
}
function stick(origin, before, after) {
  for (let i = before; i < after; i++) {
    const piece = $(`.sheet [data-piece="${i}"]`)
    const box = piece.getBoundingClientRect()
    const scale = $('.sheet .slots').getBoundingClientRect().width / 78
    piece.style.transformBox = 'fill-box'
    piece.style.transformOrigin = 'center'
    piece.animate([
      { transform: `translate(${(origin.x + origin.width / 2 - box.x - box.width / 2) / scale}px,${(origin.y + origin.height / 2 - box.y - box.height / 2) / scale}px) scale(1.300) rotate(-14deg)` },
      { transform: 'scale(1.350) rotate(5deg)', offset: .7, easing: 'cubic-bezier(.6,0,1,.6)' },
      { transform: 'none' },
    ], { duration: 520, delay: (i - before) * 80, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' })
  }
}
start({ render: draw, animate: stick })
