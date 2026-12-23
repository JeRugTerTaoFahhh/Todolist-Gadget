import { describe, expect, it } from 'vitest'
import { contrast, PALETTE_IDS, PALETTES, themeColors, type Colors } from '../shared/theme'

const accents = ['#cf3160', '#ffff00', '#000000', '#ffffff', '#808080', '#00ff00', '#0000ff', '#ff8800', '#7fd4c1', '#e0607e', '#767676']
const pairs: [keyof Colors, keyof Colors][] = [
  ['ink', 'ground'], ['ink', 'shelf'], ['quiet', 'ground'], ['quiet', 'shelf'], ['accentText', 'ground'], ['accentText', 'shelf'], ['onAccent', 'accent'],
]

describe.each(PALETTE_IDS)('%s', (palette) => {
  it('keeps text readable with its own accent and with any chosen one', () => {
    for (const accent of [PALETTES[palette].accent, ...accents]) {
      for (const [mode, colors] of Object.entries(themeColors({ palette, accent }))) {
        for (const [text, background] of pairs) {
          expect(contrast(colors[text], colors[background]), `${mode} ${accent} ${text} on ${background}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })
})

it('keeps the approved default colors', () => {
  expect(themeColors({ palette: 'mint', accent: '#cf3160' }).light).toMatchObject({ ground: '#eef5f2', shelf: '#cfe3dc', accent: '#cf3160', onAccent: '#ffffff' })
})
