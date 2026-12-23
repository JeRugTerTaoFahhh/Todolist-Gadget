export type ThemeChoice = { palette: PaletteId; accent: string }
export type Colors = Record<'ground' | 'shelf' | 'ink' | 'quiet' | 'line' | 'glass' | 'cut' | 'accent' | 'onAccent' | 'accentText' | 'tint1' | 'tint2', string>

/** A hue of null keeps the approved green-tinted neutrals. */
export const PALETTES = {
  mint: { name: 'มินต์เชอร์รี', hue: null, chroma: 1, accent: '#cf3160' },
  sky: { name: 'ฟ้าส้มจี๊ด', hue: 235, chroma: 1.1, accent: '#c94a12' },
  butter: { name: 'เนยบลูเบอร์รี', hue: 98, chroma: 1.5, accent: '#2f5fc4' },
  taro: { name: 'เผือกใบเตย', hue: 312, chroma: 1.1, accent: '#1f7d54' },
  guava: { name: 'ฝรั่งแดง', hue: 12, chroma: 1.2, accent: '#a83279' },
  sesame: { name: 'งาดำ', hue: 260, chroma: 0.25, accent: '#3d4654' },
} as const
export type PaletteId = keyof typeof PALETTES
export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[]

const NEUTRALS = {
  light: { ground: '#eef5f2', shelf: '#cfe3dc', ink: '#14332c', quiet: '#456059', line: '#64857a', glass: '#6f9d90' },
  dark: { ground: '#142b25', shelf: '#1f4238', ink: '#e6f3ee', quiet: '#a9c5bb', line: '#6d9184', glass: '#8fbcae' },
}

type Lch = { l: number; c: number; h: number }
const linear = (hex: string) => [1, 3, 5].map((i) => {
  const v = parseInt(hex.slice(i, i + 2), 16) / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}) as [number, number, number]

function toLch(hex: string): Lch {
  const [r, g, b] = linear(hex)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(x, y), h: Math.atan2(y, x) }
}

function toHex({ l, c, h }: Lch): string {
  const x = c * Math.cos(h)
  const y = c * Math.sin(h)
  const L = (l + 0.3963377774 * x + 0.2158037573 * y) ** 3
  const M = (l - 0.1055613458 * x - 0.0638541728 * y) ** 3
  const S = (l - 0.0894841775 * x - 1.291485548 * y) ** 3
  const rgb = [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ]
  // Outside sRGB, give up chroma rather than let a clipped channel shift the hue.
  if (c > 0.002 && rgb.some((v) => v < -0.0005 || v > 1.0005)) return toHex({ l, c: c * 0.96, h })
  return `#${rgb.map((v) => {
    const u = Math.min(1, Math.max(0, v))
    return Math.round(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')
  }).join('')}`
}

const luminance = (hex: string) => {
  const [r, g, b] = linear(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Walks lightness one way until the color is readable on every background, keeping its hue. */
function readable(hex: string, backgrounds: string[], ratio: number, step: 0.01 | -0.01) {
  const lch = toLch(hex)
  let color = hex
  while (backgrounds.some((bg) => contrast(color, bg) < ratio) && (step > 0 ? lch.l < 1 : lch.l > 0)) {
    lch.l += step
    color = toHex(lch)
  }
  return color
}
const lighter = (hex: string, l: number, c: number) => {
  const lch = toLch(hex)
  return toHex({ l: Math.min(0.93, lch.l + l), c: lch.c * c, h: lch.h })
}

function build(mode: 'light' | 'dark', { palette, accent: chosen }: ThemeChoice): Colors {
  const { hue, chroma } = PALETTES[palette]
  const tint = (hex: string) => {
    const { l, c } = toLch(hex)
    return hue === null ? hex : toHex({ l, c: c * chroma, h: (hue * Math.PI) / 180 })
  }
  const base = NEUTRALS[mode]
  const ground = tint(base.ground)
  const shelf = tint(base.shelf)
  const dark = mode === 'dark'

  let accent = dark ? readable(chosen, [ground], 5, 0.01) : chosen
  let onAccent = '#ffffff'
  const onWhite = contrast(accent, onAccent)
  if (onWhite < 3.6) onAccent = toHex({ l: 0.18, c: 0.04, h: toLch(accent).h })
  else if (onWhite < 4.5) accent = readable(accent, [onAccent], 4.5, -0.01)

  return {
    ground, shelf, ink: tint(base.ink), quiet: tint(base.quiet), line: tint(base.line), glass: tint(base.glass),
    cut: dark ? ground : '#ffffff',
    accent, onAccent,
    accentText: readable(accent, [ground, shelf], 4.5, dark ? 0.01 : -0.01),
    tint1: dark ? lighter(accent, -0.12, 0.95) : lighter(accent, 0.15, 0.75),
    tint2: lighter(accent, dark ? 0.12 : 0.25, 0.5),
  }
}

/** For pictures that are drawn once and then shown on either ground, as in the iPhone widget. */
export function imageColors(choice: ThemeChoice) {
  const { light, dark } = themeColors(choice)
  const accent = readable(light.accent, [dark.ground], 3, 0.01)
  return { accent, tint1: lighter(accent, 0.12, 0.8), tint2: lighter(accent, 0.22, 0.55), line: readable(light.line, [dark.ground], 3, 0.01) }
}

export const themeColors = (choice: ThemeChoice) => ({ light: build('light', choice), dark: build('dark', choice) })
