// Puts the outlines of Itim into widget/Todolist-Gadget.js, then checks the widget's Thai mark placement
// against the font's own rules. Run it again only when the font or the character list changes.
import fs from 'node:fs'
import * as fontkit from 'fontkit'

const root = new URL('..', import.meta.url)
const open = (name) => fontkit.create(fs.readFileSync(new URL(`node_modules/@fontsource/itim/files/itim-${name}-400-normal.woff2`, root)))
const thai = open('thai')
const latin = open('latin')
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i))

const glyphs = {}
const add = (key, glyph) => {
  let [x, y] = [0, 0]
  let data = ''
  for (const { command, args } of glyph.path.commands) {
    const letter = { moveTo: 'm', lineTo: 'l', quadraticCurveTo: 'q', bezierCurveTo: 'c', closePath: 'z' }[command]
    const values = []
    let [nextX, nextY] = [x, y]
    for (let i = 0; i < args.length; i += 2) {
      nextX = Math.round(args[i])
      nextY = Math.round(args[i + 1])
      values.push(nextX - x, nextY - y)
    }
    ;[x, y] = [nextX, nextY]
    data += letter + values.join(' ').replaceAll(' -', '-')
  }
  glyphs[key] = `${Math.round(glyph.advanceWidth)}${data}`
}
for (const char of [...range(0x20, 0x7e), ...'–—‘’“”…·×°']) add(char, latin.glyphForCodePoint(char.codePointAt(0)))
for (const char of [...range(0xe01, 0xe3a), ...range(0xe3f, 0xe4d), ...range(0xe50, 0xe59)]) add(char, thai.glyphForCodePoint(char.codePointAt(0)))

for (const base of 'ญฐฎฏฤฦ') add(`${base}s`, thai.layout(`${base}ุ`).glyphs[0])
add('ฬs', thai.layout('ฬี').glyphs[0])

/** Where marks go, relative to the end of the letter, for each group of letters that the font treats alike. */
const tones = [...'่้๊๋์']
const parts = [...[...'ัิีึื็ํ'].flatMap((vowel) => ['', ...tones].map((tone) => vowel + tone)), ...tones, ...'ฺุู']
const groups = {}
for (const base of range(0xe01, 0xe2e)) {
  const places = parts.map((part) => {
    const { glyphs: drawn, positions } = thai.layout(base + part)
    return [part, drawn.slice(1).map((glyph, i) => {
      // n is a narrow shape and s a small one.
      const key = part[i] + ({ narrow: 'n', small: 's' }[glyph.name.split('.')[1]] ?? '')
      if (!(key in glyphs)) add(key, glyph)
      return `${key} ${Math.round(positions[i + 1].xOffset)} ${Math.round(positions[i + 1].yOffset)}`
    }).join(' ')]
  })
  const like = JSON.stringify(places)
  groups[like] = (groups[like] ?? '') + base
}

const path = new URL('widget/Todolist-Gadget.js', root)
const table = Object.entries(groups).map(([places, letters]) => `  '${letters}': {\n${JSON.parse(places).map(([part, value]) => `    '${part}': '${value}',`).join('\n')}\n  },`).join('\n')
const block = `const GLYPHS = {\n${Object.entries(glyphs).map(([key, data]) => `  ${key === "'" ? `"'"` : `'${key.replace('\\', '\\\\')}'`}: '${data}',`).join('\n')}\n}\nconst MARKS = {\n${table}\n}\n`
const source = fs.readFileSync(path, 'utf8').replaceAll('\r', '').replace(/const GLYPHS = \{\n[\s\S]*?\n\}\n(const MARKS = \{\n[\s\S]*?\n\}\n)?/, () => block)
fs.writeFileSync(path, source)

const placing = source.match(/\/\/ Text in Itim[\s\S]*?\/\/ End of text placing/)[0]
const placeCluster = new Function(`${block}${placing}\nreturn placeCluster`)()
const marks = [...'ัิีึื็ํ'].flatMap((vowel) => ['', ...'่้๊๋์'].map((tone) => vowel + tone))
marks.push('', ...'่้๊๋์', ...['', ...'่้๊๋์'].map((tone) => `${tone}ำ`), ...[...'ฺุู'].flatMap((vowel) => ['', ...'่้๊๋์'].map((tone) => vowel + tone)))
let checked = 0
for (const base of range(0xe01, 0xe2e)) for (const mark of marks) {
  const { glyphs: drawn, positions } = thai.layout(base + mark)
  let pen = 0
  const wanted = drawn.map((glyph, i) => {
    const x = pen + positions[i].xOffset
    pen += positions[i].xAdvance
    return { d: glyph.path.toSVG(), x, y: positions[i].yOffset }
  })
  const got = placeCluster(base + mark)
  const name = (key) => key.length === 1 ? thai.glyphForCodePoint(key.codePointAt(0)) : null
  const same = got.width === pen && got.glyphs.length === wanted.length && wanted.every((glyph, i) => {
    const [key, x, y] = got.glyphs[i]
    const plain = name(key)
    return Math.abs(x - glyph.x) <= 1 && Math.abs(y - glyph.y) <= 1 && (plain ? plain.path.toSVG() === glyph.d : glyphs[key] !== undefined && glyph.d !== name(key[0]).path.toSVG())
  })
  if (!same) throw new Error(`"${base + mark}" is placed differently: ${JSON.stringify(got.glyphs)} instead of ${JSON.stringify(wanted.map(({ x, y }) => [x, y]))}`)
  checked++
}
console.log(`${Object.keys(glyphs).length} glyphs, ${Math.round(block.length / 1024)} KB, ${checked} Thai combinations placed like the font`)
