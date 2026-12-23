import type { Quest, TodayQuest } from '../shared/api'

const thai = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', ...options })
  return (day: string) => format.format(new Date(`${day}T00:00:00Z`))
}
export const longDay = thai({ weekday: 'long', day: 'numeric', month: 'long' })
export const shortDay = thai({ day: 'numeric', month: 'short' })
export const weekdayInitial = thai({ weekday: 'narrow' })
export const number = (value: number) => value.toLocaleString('th-TH')

export const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
export const WEEKDAY_NAMES = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']

export const daysApart = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

export function schedule({ repeat, weekdays, dueOn }: Quest) {
  const how = repeat === 'once' ? 'ครั้งเดียว'
    : repeat === 'daily' || weekdays === 127 ? 'ทุกวัน'
    : `ทุก ${WEEKDAYS.filter((_, i) => weekdays & (1 << i)).join(' ')}`
  if (!dueOn) return how
  return repeat === 'once' ? `${how} กำหนด ${shortDay(dueOn)}` : `${how} ถึง ${shortDay(dueOn)}`
}

export function questDetail({ category, repeat, dueOn, note }: TodayQuest, day: string) {
  const due = repeat === 'once' && dueOn ? (dueOn === day ? 'กำหนดวันนี้' : `กำหนด ${shortDay(dueOn)}`) : null
  return [category, due, note].filter(Boolean).join(', ')
}
