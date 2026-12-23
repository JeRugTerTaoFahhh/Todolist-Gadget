import { describe, expect, it } from 'vitest'
import { dailyAverage, dayEndsAt, dayOf, isTimezone, levelFor, occurrenceOn } from '../worker/rules'

const at = (time: string) => Date.parse(time)

describe('day boundary', () => {
  it('uses the chosen time zone and start time', () => {
    expect(dayOf(at('2026-12-24T03:59:59+07:00'), 'Asia/Bangkok', 240)).toBe('2026-12-23')
    expect(dayOf(at('2026-12-24T04:00:00+07:00'), 'Asia/Bangkok', 240)).toBe('2026-12-24')
    expect(dayOf(at('2026-12-24T00:00:00+07:00'), 'Asia/Bangkok', 0)).toBe('2026-12-24')
    expect(dayOf(at('2026-12-31T23:30:00Z'), 'Asia/Tokyo', 0)).toBe('2027-01-01')
  })
  it('ends exactly when the next day begins, also across clock changes', () => {
    for (const [day, zone] of [['2026-12-23', 'Asia/Bangkok'], ['2026-03-07', 'America/New_York'], ['2026-10-31', 'America/New_York'], ['2026-03-28', 'Europe/London']] as const) {
      const end = dayEndsAt(day, zone, 240)
      expect(dayOf(end - 1, zone, 240)).toBe(day)
      expect(dayOf(end, zone, 240) > day).toBe(true)
    }
  })
  it('knows real time zones', () => {
    expect(isTimezone('Asia/Bangkok')).toBe(true)
    expect(isTimezone('Mars/Base')).toBe(false)
  })
})

describe('recurrence', () => {
  const base = { weekdays: 0, startsOn: '2026-12-20', dueOn: null }
  it('keeps one occurrence for a one-time quest however late it is', () => {
    expect(occurrenceOn('2026-12-23', { ...base, repeat: 'once' })).toBe('2026-12-20')
    expect(occurrenceOn('2027-01-23', { ...base, repeat: 'once', dueOn: '2026-12-25' })).toBe('2026-12-20')
  })
  it('gives a daily quest one per day until its last day', () => {
    expect(occurrenceOn('2026-12-23', { ...base, repeat: 'daily', dueOn: '2026-12-23' })).toBe('2026-12-23')
    expect(occurrenceOn('2026-12-24', { ...base, repeat: 'daily', dueOn: '2026-12-23' })).toBeNull()
  })
  it('follows the chosen weekdays', () => {
    const mondayAndWednesday = { ...base, repeat: 'weekly' as const, weekdays: 0b0001010 }
    expect(occurrenceOn('2026-12-23', mondayAndWednesday)).toBe('2026-12-23')
    expect(occurrenceOn('2026-12-24', mondayAndWednesday)).toBeNull()
  })
})

it('needs 100, 150, 200 XP for successive levels', () => {
  expect(levelFor(0)).toEqual({ level: 1, xp: 0, current: 0, needed: 100 })
  expect(levelFor(99).level).toBe(1)
  expect(levelFor(100)).toEqual({ level: 2, xp: 100, current: 0, needed: 150 })
  expect(levelFor(250)).toEqual({ level: 3, xp: 250, current: 0, needed: 200 })
})

it('hides the average until there are three days of data', () => {
  expect(dailyAverage(50, null, '2026-12-23')).toBeNull()
  expect(dailyAverage(50, '2026-12-22', '2026-12-23')).toBeNull()
  expect(dailyAverage(60, '2026-12-21', '2026-12-23')).toBe(20)
  expect(dailyAverage(70, '2026-01-01', '2026-12-23')).toBe(10)
})
