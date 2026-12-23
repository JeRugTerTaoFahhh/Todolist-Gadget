import { ApiError, integer, optionalText, readFields, text, violates, type Fields } from './http'
import { readBalance, shortOfPoints } from './quests'
import { addDays, AVERAGE_WINDOW, dailyAverage } from './rules'
import { loadToday, type Today } from './settings'

const COLUMNS = `id, name, price, icon, note, stock, position,
  (SELECT updated_at FROM reward_images WHERE reward_id = rewards.id) AS imageVersion`
export type Reward = {
  id: number; name: string; price: number; icon: string | null; note: string | null; stock: number | null
  position: number; imageVersion: number | null
}
const MAX_PRICE = 1_000_000
const MAX_IMAGE = 300_000
const IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png']

export async function findReward(env: Env, id: number) {
  const reward = await env.DB.prepare(`SELECT ${COLUMNS} FROM rewards WHERE id = ? AND deleted_at IS NULL`).bind(id).first<Reward>()
  if (!reward) throw new ApiError(404, 'ไม่พบรางวัลนี้')
  return reward
}

async function averagePerDay(env: Env, { day }: Today) {
  const row = await env.DB.prepare(
    `SELECT (SELECT COALESCE(SUM(points), 0) FROM completions WHERE undone_at IS NULL AND completed_on > ?) AS total,
       (SELECT MIN(completed_on) FROM completions WHERE undone_at IS NULL) AS firstDay`,
  ).bind(addDays(day, -AVERAGE_WINDOW)).first<{ total: number; firstDay: string | null }>()
  return dailyAverage(row!.total, row!.firstDay, day)
}
const daysFor = (price: number, average: number | null) => average === null ? null : Math.ceil(price / average)

export async function listRewards(env: Env) {
  const today = await loadToday(env)
  const [{ results }, average] = await Promise.all([
    env.DB.prepare(`SELECT ${COLUMNS} FROM rewards WHERE deleted_at IS NULL ORDER BY position, id`).all<Reward>(),
    averagePerDay(env, today),
  ])
  return { goalRewardId: today.goalRewardId, rewards: results.map((reward) => ({ ...reward, estimatedDays: daysFor(reward.price, average) })) }
}

export async function estimate(env: Env, price: number) {
  return { estimatedDays: daysFor(integer(price, 'ราคา', 1, MAX_PRICE), await averagePerDay(env, await loadToday(env))) }
}

function parseReward(fields: Fields, current: Reward | null) {
  const pick = (key: keyof Reward) => fields[key] === undefined ? current?.[key] : fields[key]
  const stock = pick('stock') ?? null
  return {
    name: text(pick('name'), 'ชื่อรางวัล', 120),
    price: integer(pick('price'), 'ราคา', 1, MAX_PRICE),
    icon: optionalText(pick('icon'), 'ไอคอน', 40),
    note: optionalText(pick('note'), 'โน้ต', 2000),
    stock: stock === null ? null : integer(stock, 'จำนวน', 0, 9999),
  }
}

export async function createReward(request: Request, env: Env) {
  const { name, price, icon, note, stock } = parseReward(await readFields(request), null)
  const reward = await env.DB.prepare(
    `INSERT INTO rewards (name, price, icon, note, stock, position)
     SELECT ?, ?, ?, ?, ?, COALESCE(MAX(position), 0) + 1 FROM rewards RETURNING ${COLUMNS}`,
  ).bind(name, price, icon, note, stock).first<Reward>()
  return reward!
}

export async function updateReward(request: Request, env: Env, id: number) {
  const fields = await readFields(request)
  const { name, price, icon, note, stock } = parseReward(fields, await findReward(env, id))
  // Leaving stock out of the request must not overwrite a purchase made since the row was read.
  await env.DB.prepare('UPDATE rewards SET name = ?, price = ?, icon = ?, note = ?, stock = CASE WHEN ? THEN ? ELSE stock END WHERE id = ?')
    .bind(name, price, icon, note, fields.stock === undefined ? 0 : 1, stock, id).run()
  return findReward(env, id)
}

export async function deleteReward(env: Env, id: number) {
  await findReward(env, id)
  await env.DB.batch([
    env.DB.prepare('UPDATE rewards SET deleted_at = ? WHERE id = ?').bind(Date.now(), id),
    env.DB.prepare('UPDATE settings SET goal_reward_id = NULL WHERE goal_reward_id = ?').bind(id),
    env.DB.prepare('DELETE FROM reward_images WHERE reward_id = ?').bind(id),
  ])
}

export async function setGoal(request: Request, env: Env) {
  const { rewardId } = await readFields(request)
  const id = rewardId === null ? null : (await findReward(env, integer(rewardId, 'รหัสรางวัล', 1, Number.MAX_SAFE_INTEGER))).id
  await env.DB.prepare('UPDATE settings SET goal_reward_id = ?').bind(id).run()
  return { goalRewardId: id }
}

export async function putImage(request: Request, env: Env, id: number) {
  await findReward(env, id)
  const type = request.headers.get('Content-Type') ?? ''
  if (!IMAGE_TYPES.includes(type)) throw new ApiError(415, 'ใช้ได้เฉพาะรูป WebP, JPEG หรือ PNG')
  const bytes = await request.arrayBuffer()
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE) throw new ApiError(413, 'รูปต้องไม่เกิน 300 KB')
  await env.DB.prepare('INSERT OR REPLACE INTO reward_images (reward_id, type, bytes, updated_at) VALUES (?, ?, ?, ?)')
    .bind(id, type, bytes, Date.now()).run()
  return findReward(env, id)
}

export async function getImage(env: Env, id: number) {
  const image = await env.DB.prepare('SELECT type, bytes FROM reward_images WHERE reward_id = ?').bind(id)
    .first<{ type: string; bytes: number[] }>()
  if (!image) throw new ApiError(404, 'ไม่มีรูป')
  return new Response(new Uint8Array(image.bytes), {
    headers: { 'Content-Type': image.type, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  })
}

export async function deleteImage(env: Env, id: number) {
  await env.DB.prepare('DELETE FROM reward_images WHERE reward_id = ?').bind(id).run()
}

export async function redeem(request: Request, env: Env) {
  const { rewardId } = await readFields(request)
  const id = integer(rewardId, 'รหัสรางวัล', 1, Number.MAX_SAFE_INTEGER)
  const requestKey = request.headers.get('Idempotency-Key') ?? ''
  if (!/^[\w-]{16,64}$/.test(requestKey)) throw new ApiError(400, 'ต้องมี Idempotency-Key')
  const ledgerKey = `redeem:${requestKey}`
  const now = Date.now()
  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO redemptions (reward_id, reward_name, price, request_key, redeemed_at)
         SELECT id, name, price, ?2, ?3 FROM rewards WHERE id = ?1 AND deleted_at IS NULL ON CONFLICT DO NOTHING`,
      ).bind(id, requestKey, now),
      env.DB.prepare(
        `UPDATE rewards SET stock = stock - 1 WHERE stock IS NOT NULL
           AND id = (SELECT reward_id FROM redemptions WHERE request_key = ?1)
           AND NOT EXISTS (SELECT 1 FROM ledger WHERE idempotency_key = ?2)`,
      ).bind(requestKey, ledgerKey),
      env.DB.prepare(
        `INSERT INTO ledger (delta, reason, ref_id, idempotency_key, created_at)
         SELECT -price, 'redeem', id, ?2, ?3 FROM redemptions
         WHERE request_key = ?1 AND NOT EXISTS (SELECT 1 FROM ledger WHERE idempotency_key = ?2)`,
      ).bind(requestKey, ledgerKey, now),
    ])
  } catch (error) {
    if (violates(error, 'stock_not_negative')) throw new ApiError(409, 'รางวัลนี้หมดแล้ว')
    throw await shortOfPoints(env, error, (await findReward(env, id)).price, 'แลกไม่ได้')
  }
  const saved = await env.DB.prepare('SELECT id, reward_id AS rewardId, price FROM redemptions WHERE request_key = ?').bind(requestKey)
    .first<{ id: number; rewardId: number; price: number }>()
  if (!saved) throw new ApiError(404, 'ไม่พบรางวัลนี้')
  if (saved.rewardId !== id) throw new ApiError(409, 'Idempotency-Key นี้ใช้กับรางวัลอื่นไปแล้ว')
  return { redemptionId: saved.id, price: saved.price, balance: await readBalance(env) }
}

type Redemption = { id: number; rewardId: number; name: string; price: number; redeemedAt: number; usedAt: number | null }

export async function listBag(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT id, reward_id AS rewardId, reward_name AS name, price, redeemed_at AS redeemedAt, used_at AS usedAt
     FROM redemptions WHERE refunded_at IS NULL ORDER BY redeemed_at DESC, id DESC LIMIT 200`,
  ).all<Redemption>()
  return { items: results }
}

async function redemptionState(env: Env, id: number) {
  const row = await env.DB.prepare('SELECT price, used_at AS usedAt, refunded_at AS refundedAt FROM redemptions WHERE id = ?').bind(id)
    .first<{ price: number; usedAt: number | null; refundedAt: number | null }>()
  if (!row) throw new ApiError(404, 'ไม่พบของชิ้นนี้')
  return row
}

export async function useRedemption(env: Env, id: number) {
  await env.DB.prepare('UPDATE redemptions SET used_at = ? WHERE id = ? AND used_at IS NULL AND refunded_at IS NULL').bind(Date.now(), id).run()
  const { usedAt } = await redemptionState(env, id)
  if (usedAt === null) throw new ApiError(409, 'ชิ้นนี้คืนไปแล้ว')
  return { usedAt }
}

export async function refund(env: Env, id: number) {
  const now = Date.now()
  await env.DB.batch([
    env.DB.prepare('UPDATE redemptions SET refunded_at = ? WHERE id = ? AND used_at IS NULL AND refunded_at IS NULL').bind(now, id),
    env.DB.prepare(
      `UPDATE rewards SET stock = stock + 1 WHERE stock IS NOT NULL
         AND id = (SELECT reward_id FROM redemptions WHERE id = ?1 AND refunded_at IS NOT NULL)
         AND NOT EXISTS (SELECT 1 FROM ledger WHERE idempotency_key = 'refund:' || CAST(?1 AS INTEGER))`,
    ).bind(id),
    env.DB.prepare(
      `INSERT INTO ledger (delta, reason, ref_id, idempotency_key, created_at)
       SELECT price, 'refund', id, 'refund:' || id, ?2 FROM redemptions
       WHERE id = ?1 AND refunded_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ledger WHERE idempotency_key = 'refund:' || redemptions.id)`,
    ).bind(id, now),
  ])
  const { price, refundedAt } = await redemptionState(env, id)
  if (refundedAt === null) throw new ApiError(409, 'ชิ้นนี้ใช้ไปแล้ว คืนไม่ได้')
  return { points: price, balance: await readBalance(env) }
}
