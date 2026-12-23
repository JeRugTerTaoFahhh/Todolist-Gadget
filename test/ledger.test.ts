import { env } from 'cloudflare:workers'
import { expect, it } from 'vitest'
import { at, cached, freshDatabase, ledgerSum, signIn } from './helpers'

function randomFrom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

it('keeps the balance equal to the ledger through 1,000 random actions', { timeout: 60_000 }, async () => {
  await freshDatabase()
  const web = await signIn()
  const random = randomFrom(20261223)
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]!
  const quests = await Promise.all([5, 10, 20, 40, 137].map(async (points) => ({ ...(await web.quest({ points, repeat: 'daily' })), attempt: 1, active: 0 })))
  const rewards = await Promise.all([15, 60, 200].map((price) => web.reward({ price })))
  const completions: { id: number; points: number; quest: (typeof quests)[number]; day: number }[] = []
  const bag: { id: number; price: number }[] = []
  // An independent book, so the test does not trust the code under test.
  const expected = { points: 0, xp: 0 }
  const seen = { quest: 0, undo: 0, redeem: 0, refund: 0, refused: 0 }
  let day = 0

  for (let step = 0; step < 1000; step++) {
    if (step % 20 === 19) {
      day++
      at(new Date(Date.UTC(2026, 11, 23 + day, 5)).toISOString())
      for (const quest of quests) Object.assign(quest, { attempt: 1, active: 0 })
    }
    const action = random()
    const open = quests.filter((quest) => !quest.active)
    if (action < 0.4 && open.length) {
      const quest = pick(open)
      const date = new Date(Date.UTC(2026, 11, 23 + day)).toISOString().slice(0, 10)
      const reply = await web.completeWith({ questId: quest.id, occurrenceDate: date, attempt: quest.attempt })
      expect(reply.status).toBe(200)
      const { completionId } = await reply.json<{ completionId: number }>()
      quest.active = completionId
      completions.push({ id: completionId, points: quest.points, quest, day })
      expected.points += quest.points
      expected.xp += quest.points
      seen.quest++
    } else if (action < 0.6 && completions.length) {
      const target = pick(completions)
      const reply = await web.web('POST', `/api/completions/${target.id}/undo`)
      if (expected.points < target.points) {
        expect(reply.status).toBe(409)
        seen.refused++
      } else {
        expect(reply.status).toBe(200)
        completions.splice(completions.indexOf(target), 1)
        if (target.day === day) Object.assign(target.quest, { active: 0, attempt: target.quest.attempt + 1 })
        expected.points -= target.points
        expected.xp -= target.points
        seen.undo++
      }
    } else if (action < 0.85) {
      const reward = pick(rewards)
      const reply = await web.redeem(reward.id)
      if (expected.points < reward.price) {
        expect(reply.status).toBe(409)
        seen.refused++
      } else {
        expect(reply.status).toBe(200)
        bag.push({ id: (await reply.json<{ redemptionId: number }>()).redemptionId, price: reward.price })
        expected.points -= reward.price
        seen.redeem++
      }
    } else if (bag.length) {
      const [item] = bag.splice(Math.floor(random() * bag.length), 1)
      expect((await web.web('POST', `/api/redemptions/${item!.id}/refund`)).status).toBe(200)
      expected.points += item!.price
      seen.refund++
    }
    if (step % 25 === 0) expect(await cached()).toEqual(expected)
  }

  expect(await cached()).toEqual(expected)
  expect(await ledgerSum()).toEqual(expected)
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM ledger').first('n')).toBe(seen.quest + seen.undo + seen.redeem + seen.refund)
  for (const count of Object.values(seen)) expect(count).toBeGreaterThan(20)
})
