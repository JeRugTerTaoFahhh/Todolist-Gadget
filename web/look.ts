import type { Appearance } from '../shared/api'
import { themeColors } from '../shared/theme'

const systemDark = matchMedia('(prefers-color-scheme: dark)')
const KEY = 'appearance'
let current: Appearance | null = null

function paint() {
  if (!current) return
  const dark = current.mode === 'dark' || (current.mode === 'system' && systemDark.matches)
  const colors = themeColors(current)[dark ? 'dark' : 'light']
  const root = document.documentElement
  for (const [name, value] of Object.entries(colors)) root.style.setProperty(`--${name}`, value)
  root.style.colorScheme = dark ? 'dark' : 'light'
  root.dataset.corners = current.corners
  root.dataset.density = current.density
  document.querySelector('meta[name="theme-color"]')!.setAttribute('content', colors.ground)
}
systemDark.addEventListener('change', paint)

export function applyLook(appearance: Appearance) {
  current = appearance
  localStorage.setItem(KEY, JSON.stringify(appearance))
  paint()
}

/** Paints the last known look before the first render, so the page does not flash another theme. */
export function restoreLook() {
  const saved = localStorage.getItem(KEY)
  if (saved) current = JSON.parse(saved) as Appearance
  paint()
}
