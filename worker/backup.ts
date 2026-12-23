import type { ImportCounts } from '../shared/api'
import { ApiError } from './http'

const TABLES = {
  quests: ['id', 'name', 'note', 'points', 'repeat', 'weekdays', 'due_on', 'category', 'position', 'starts_on', 'done_on', 'archived_at', 'deleted_at'],
  rewards: ['id', 'name', 'price', 'icon', 'note', 'stock', 'position', 'deleted_at'],
  completions: ['id', 'quest_id', 'occurrence_date', 'attempt', 'quest_name', 'points', 'completed_on', 'completed_at', 'undone_at'],
  redemptions: ['id', 'reward_id', 'reward_name', 'price', 'request_key', 'redeemed_at', 'used_at', 'refunded_at'],
  ledger: ['id', 'delta', 'reason', 'ref_id', 'idempotency_key', 'created_at'],
}
const NAMES = Object.keys(TABLES) as (keyof typeof TABLES)[]
const ROWS_PER_CHUNK = 250
const MAX_PART = 1_500_000

/** SQLite writes the JSON, so years of history stay within the CPU limit of the free plan. */
export async function exportTables(env: Env) {
  const results = await env.DB.batch<{ rows: string }>(NAMES.map((name) => {
    const fields = TABLES[name].map((column) => `'${column}', ${column}`).join(', ')
    return env.DB.prepare(
      `SELECT json_group_array(json_object(${fields}) ORDER BY id) AS rows FROM ${name} GROUP BY id / ${ROWS_PER_CHUNK} ORDER BY id / ${ROWS_PER_CHUNK}`,
    )
  }))
  const tables = NAMES.map((name, i) => {
    const chunks = results[i]!.results.map(({ rows }) => rows.slice(1, -1))
    return `"${name}":[${chunks.join(',')}]`
  })
  return new Response(`{${tables.join(',')}}`, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
}

export async function putImportPart(request: Request, env: Env, id: number) {
  const body = await request.text()
  if (new TextEncoder().encode(body).length > MAX_PART) throw new ApiError(413, 'ข้อมูลใหญ่เกินไป')
  try {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM import_parts WHERE id >= ?').bind(id),
      env.DB.prepare('INSERT INTO import_parts (id, body) VALUES (?, ?)').bind(id, body),
    ])
  } catch (error) {
    if (error instanceof Error && error.message.includes('constraint failed')) throw new ApiError(400, 'รูปแบบข้อมูลไม่ถูกต้อง')
    throw error
  }
}

const hasHistory = (env: Env) => env.DB.prepare('SELECT EXISTS (SELECT 1 FROM ledger) AS found').first<number>('found')

export async function importTables(env: Env): Promise<ImportCounts> {
  if (await hasHistory(env)) throw new ApiError(409, 'ที่นี่มีประวัติแต้มแล้ว นำเข้าได้เฉพาะตอนที่ยังไม่มีแต้ม')

  // A second balance row breaks its CHECK, which is what makes the whole batch roll back.
  const failWhen = (condition: string) => env.DB.prepare(`INSERT INTO balance (id, points, xp) SELECT 2, 0, 0 WHERE ${condition}`)
  const copy = (name: keyof typeof TABLES) => env.DB.prepare(
    `INSERT INTO ${name} (${TABLES[name].join(', ')})
     SELECT ${TABLES[name].map((column) => `item.value ->> '${column}'`).join(', ')}
     FROM import_parts, json_each(import_parts.body, '$.${name}') AS item ORDER BY item.value ->> 'id'`,
  )
  try {
    await env.DB.batch([
      failWhen('EXISTS (SELECT 1 FROM ledger)'),
      env.DB.prepare('UPDATE settings SET goal_reward_id = NULL'),
      env.DB.prepare('DELETE FROM reward_images'),
      env.DB.prepare('DELETE FROM rewards'),
      env.DB.prepare('DELETE FROM quests'),
      ...NAMES.map(copy),
      failWhen(`(SELECT xp FROM balance) IS NOT (SELECT COALESCE(SUM(points), 0) FROM completions WHERE undone_at IS NULL)
        OR (SELECT points FROM balance) IS NOT (SELECT xp FROM balance) - (SELECT COALESCE(SUM(price), 0) FROM redemptions WHERE refunded_at IS NULL)`),
      failWhen(`EXISTS (SELECT 1 FROM quests WHERE starts_on IS NOT date(starts_on) OR due_on IS NOT date(due_on) OR done_on IS NOT date(done_on))
        OR EXISTS (SELECT 1 FROM completions WHERE completed_on IS NOT date(completed_on) OR occurrence_date IS NOT date(occurrence_date))`),
      env.DB.prepare('DELETE FROM import_parts'),
    ])
  } catch (error) {
    if (error instanceof Error && /constraint failed|malformed JSON/.test(error.message)) {
      throw new ApiError(400, 'ข้อมูลในไฟล์ไม่ครบหรือไม่ตรงกัน ยังไม่ได้นำเข้าอะไร')
    }
    throw error
  }
  const counts = await env.DB.prepare(
    'SELECT (SELECT COUNT(*) FROM quests WHERE deleted_at IS NULL) AS quests, (SELECT COUNT(*) FROM rewards WHERE deleted_at IS NULL) AS rewards, points AS balance FROM balance',
  ).first<ImportCounts>()
  return counts!
}
