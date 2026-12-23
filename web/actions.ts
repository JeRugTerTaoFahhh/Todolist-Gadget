import type { Completion, Occurrence } from '../shared/api'
import { ApiFailure, call, messageOf, refresh } from './api'
import { moveFrom } from './Jar'
import { wakeSound } from './sound'
import { say } from './toast'

const settle = (paths: string[]) => Promise.all(paths.map(refresh))

export async function complete({ questId, occurrenceDate, attempt }: Occurrence, unit: string, source: Element | null) {
  wakeSound()
  try {
    const done = await call<Completion>('POST', '/api/completions', { questId, occurrenceDate, attempt }, {
      'Idempotency-Key': `quest:${questId}:${occurrenceDate}:${attempt}`,
    })
    moveFrom(source)
    say(`ได้ ${done.points} ${unit} ตอนนี้มี ${done.balance}`, { quiet: true })
  } catch (error) {
    say(messageOf(error))
  }
  await refresh('/api/dashboard')
}

export async function undo(completionId: number, reload: string, source: Element | null) {
  wakeSound()
  try {
    const { balance } = await call<{ balance: number }>('POST', `/api/completions/${completionId}/undo`)
    moveFrom(source)
    say(`ยกเลิกแล้ว ตอนนี้มี ${balance}`, { quiet: true })
  } catch (error) {
    say(messageOf(error))
  }
  await refresh(reload)
}

// Kept until the server answers, so tapping again after a dropped connection cannot pay twice.
const keys = new Map<number, string>()

export async function redeem(reward: { id: number; name: string }, paths: string[], source: Element | null) {
  wakeSound()
  const key = keys.get(reward.id) ?? crypto.randomUUID()
  keys.set(reward.id, key)
  try {
    const { redemptionId } = await call<{ redemptionId: number }>('POST', '/api/redemptions', { rewardId: reward.id }, { 'Idempotency-Key': key })
    keys.delete(reward.id)
    moveFrom(source)
    say(`${reward.name}อยู่ในกระเป๋าแล้ว`, { action: { label: 'คืน', run: () => void refund(redemptionId, paths) } })
  } catch (error) {
    if (error instanceof ApiFailure && error.status >= 400 && error.status < 500) keys.delete(reward.id)
    say(messageOf(error))
  }
  await settle(paths)
}

export async function refund(redemptionId: number, paths: string[], source: Element | null = null) {
  try {
    const { balance } = await call<{ balance: number }>('POST', `/api/redemptions/${redemptionId}/refund`)
    moveFrom(source)
    say(`คืนแล้ว ตอนนี้มี ${balance}`)
  } catch (error) {
    say(messageOf(error))
  }
  await settle(paths)
}
