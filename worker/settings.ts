import { ApiError, boolean, integer, oneOf, readFields, text, type Fields } from './http'
import type { Appearance, Settings } from '../shared/api'
import { PALETTE_IDS, PALETTES } from '../shared/theme'
import { dayEndsAt, dayOf, isTimezone } from './rules'

const DEFAULT_APPEARANCE: Appearance = {
  palette: 'mint',
  accent: PALETTES.mint.accent,
  mode: 'system',
  item: 'candy',
  unit: 'แต้ม',
  corners: 'round',
  density: 'airy',
  sound: true,
  showLevel: true,
  showStreak: true,
}

export async function loadSettings(env: Env): Promise<Settings> {
  const row = await env.DB.prepare(
    'SELECT timezone, day_start AS dayStart, appearance, goal_reward_id AS goalRewardId FROM settings',
  ).first<Omit<Settings, 'appearance'> & { appearance: string }>()
  if (!row) throw new Error('settings row is missing')
  return { ...row, appearance: { ...DEFAULT_APPEARANCE, ...(JSON.parse(row.appearance) as Partial<Appearance>) } }
}

export type Today = Settings & { now: number; day: string; endsAt: number }

export async function loadToday(env: Env): Promise<Today> {
  const settings = await loadSettings(env)
  const now = Date.now()
  const day = dayOf(now, settings.timezone, settings.dayStart)
  return { ...settings, now, day, endsAt: dayEndsAt(day, settings.timezone, settings.dayStart) }
}

const appearanceFields: { [K in keyof Appearance]: (value: unknown) => Appearance[K] } = {
  palette: (value) => oneOf(value, 'ชุดสี', PALETTE_IDS),
  accent: (value) => {
    if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) throw new ApiError(400, 'สีไม่ถูกต้อง')
    return value.toLowerCase()
  },
  mode: (value) => oneOf(value, 'โหมดสี', ['system', 'light', 'dark']),
  item: (value) => oneOf(value, 'ของในโหล', ['candy', 'star', 'button', 'leaf']),
  unit: (value) => text(value, 'ชื่อหน่วย', 12),
  corners: (value) => oneOf(value, 'ความมน', ['round', 'soft', 'square']),
  density: (value) => oneOf(value, 'ความหนาแน่น', ['airy', 'compact']),
  sound: (value) => boolean(value, 'เสียง'),
  showLevel: (value) => boolean(value, 'แถบเลเวล'),
  showStreak: (value) => boolean(value, 'streak'),
}

function parseAppearance(fields: Fields): Partial<Appearance> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => {
    if (!Object.hasOwn(appearanceFields, key)) throw new ApiError(400, `ไม่รู้จักค่า ${key}`)
    return [key, appearanceFields[key as keyof Appearance](value)]
  }))
}

export async function updateSettings(request: Request, env: Env) {
  const fields = await readFields(request)
  const { timezone, dayStart, appearance } = fields
  if (timezone !== undefined && (typeof timezone !== 'string' || !isTimezone(timezone))) throw new ApiError(400, 'ไม่รู้จักเขตเวลานี้')
  if (appearance !== undefined && (typeof appearance !== 'object' || appearance === null || Array.isArray(appearance))) {
    throw new ApiError(400, 'รูปแบบข้อมูลไม่ถูกต้อง')
  }
  await env.DB.prepare(
    'UPDATE settings SET timezone = COALESCE(?, timezone), day_start = COALESCE(?, day_start), appearance = json_patch(appearance, ?)',
  ).bind(
    timezone ?? null,
    dayStart === undefined ? null : integer(dayStart, 'เวลาเริ่มวันใหม่', 0, 1439),
    JSON.stringify(appearance ? parseAppearance(appearance as Fields) : {}),
  ).run()
  return loadSettings(env)
}
