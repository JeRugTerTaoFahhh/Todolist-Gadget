import { ApiError, boolean, date, integer, oneOf, optionalText, readFields, text, violates, type Fields } from './http'
import { occurrenceOn, type Repeat } from './rules'
import { loadToday, type Today } from './settings'

const COLUMNS = `id, name, note, points, repeat, weekdays, due_on AS dueOn, category, position,
  starts_on AS startsOn, done_on AS doneOn, archived_at IS NOT NULL AS archived`

type QuestRow = {
  id: number; name: string; note: string | null; points: number; repeat: Repeat; weekdays: number
  dueOn: string | null; category: string | null; position: number; startsOn: string; doneOn: string | null; archived: number
}
export type Quest = Omit<QuestRow, 'archived'> & { archived: boolean }
const toQuest = (row: QuestRow): Quest => ({ ...row, archived: row.archived === 1 })

export type Occurrence = { questId: number; occurrenceDate: string; attempt: number }
export type TodayQuest = Occurrence & {
  name: string; note: string | null; points: number; category: string | null; repeat: Repeat; dueOn: string | null
  done: boolean; completionId: number | null
}

export const occurrenceKey = (o: Occurrence) => `quest:${o.questId}:${o.occurrenceDate}:${o.attempt}`

// done_on mirrors the active completion of a one-time quest, so finished ones leave the index the widget reads.
const syncDoneOn = (env: Env, questId: number) => env.DB.prepare(
  `UPDATE quests SET done_on = CASE WHEN repeat = 'once' THEN (
     SELECT completed_on FROM completions WHERE quest_id = quests.id AND occurrence_date = starts_on AND undone_at IS NULL
   ) END WHERE id = ?`,
).bind(questId)

async function findQuest(env: Env, id: number) {
  const row = await env.DB.prepare(`SELECT ${COLUMNS} FROM quests WHERE id = ? AND deleted_at IS NULL`).bind(id).first<QuestRow>()
  if (!row) throw new ApiError(404, 'ไม่พบภารกิจนี้')
  return toQuest(row)
}

export async function listQuests(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM quests WHERE deleted_at IS NULL ORDER BY position, id`,
  ).all<QuestRow>()
  return { quests: results.map(toQuest) }
}

function parseQuest(fields: Fields, current: Quest | null) {
  const pick = (key: keyof Quest) => fields[key] === undefined ? current?.[key] : fields[key]
  const repeat = oneOf(pick('repeat') ?? 'once', 'รูปแบบซ้ำ', ['once', 'daily', 'weekly'])
  const dueOn = pick('dueOn') ?? null
  return {
    name: text(pick('name'), 'ชื่อภารกิจ', 120),
    note: optionalText(pick('note'), 'โน้ต', 2000),
    points: integer(pick('points') ?? 10, 'แต้ม', 1, 500),
    repeat,
    weekdays: repeat === 'weekly' ? integer(pick('weekdays'), 'วันในสัปดาห์', 1, 127) : 0,
    dueOn: dueOn === null ? null : date(dueOn, 'กำหนดส่ง'),
    category: optionalText(pick('category'), 'หมวด', 40),
  }
}

export async function createQuest(request: Request, env: Env) {
  const quest = parseQuest(await readFields(request), null)
  const { day } = await loadToday(env)
  const row = await env.DB.prepare(
    `INSERT INTO quests (name, note, points, repeat, weekdays, due_on, category, starts_on, position)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(position), 0) + 1 FROM quests RETURNING ${COLUMNS}`,
  ).bind(quest.name, quest.note, quest.points, quest.repeat, quest.weekdays, quest.dueOn, quest.category, day).first<QuestRow>()
  return toQuest(row!)
}

export async function updateQuest(request: Request, env: Env, id: number) {
  const fields = await readFields(request)
  const current = await findQuest(env, id)
  const next = parseQuest(fields, current)
  const archived = fields.archived === undefined ? current.archived : boolean(fields.archived, 'สถานะคลัง')
  const { day, now } = await loadToday(env)
  const startsOn = next.repeat === 'once' && current.repeat !== 'once' ? day : current.startsOn
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE quests SET name = ?, note = ?, points = ?, repeat = ?, weekdays = ?, due_on = ?, category = ?, starts_on = ?,
         archived_at = CASE WHEN ? THEN COALESCE(archived_at, ?) END WHERE id = ?`,
    ).bind(next.name, next.note, next.points, next.repeat, next.weekdays, next.dueOn, next.category, startsOn, archived ? 1 : 0, now, id),
    syncDoneOn(env, id),
  ])
  return findQuest(env, id)
}

export async function deleteQuest(env: Env, id: number) {
  await findQuest(env, id)
  await env.DB.prepare('UPDATE quests SET deleted_at = ? WHERE id = ?').bind(Date.now(), id).run()
}

export async function orderQuests(request: Request, env: Env) {
  const { ids } = await readFields(request)
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new ApiError(400, 'ลำดับไม่ถูกต้อง')
  const checked = JSON.stringify(ids.map((id) => integer(id, 'รหัสภารกิจ', 1, Number.MAX_SAFE_INTEGER)))
  await env.DB.prepare(
    `UPDATE quests SET position = (SELECT key + 1 FROM json_each(?1) WHERE value = quests.id)
     WHERE id IN (SELECT value FROM json_each(?1))`,
  ).bind(checked).run()
  return listQuests(env)
}

export async function todayQuests(env: Env, { day }: Today) {
  const { results } = await env.DB.prepare(
    `WITH live AS (
       SELECT *, CASE WHEN repeat = 'once' THEN starts_on ELSE ?1 END AS occurrence FROM quests
       WHERE archived_at IS NULL AND deleted_at IS NULL AND (done_on IS NULL OR done_on = ?1)
     )
     SELECT q.id, q.name, q.note, q.points, q.repeat, q.weekdays, q.category, q.due_on AS dueOn, q.starts_on AS startsOn,
       (SELECT COUNT(*) FROM completions WHERE quest_id = q.id AND occurrence_date = q.occurrence) AS attempts,
       (SELECT id FROM completions WHERE quest_id = q.id AND occurrence_date = q.occurrence AND undone_at IS NULL) AS completionId
     FROM live q ORDER BY q.position, q.id`,
  ).bind(day).all<QuestRow & { attempts: number; completionId: number | null }>()

  const today: TodayQuest[] = []
  const upcoming: TodayQuest[] = []
  for (const row of results) {
    const occurrenceDate = occurrenceOn(day, row)
    if (occurrenceDate === null) continue
    const done = row.completionId !== null
    const quest: TodayQuest = {
      questId: row.id, occurrenceDate, attempt: done ? row.attempts : row.attempts + 1, name: row.name, note: row.note, points: row.points,
      category: row.category, repeat: row.repeat, dueOn: row.dueOn, done, completionId: row.completionId,
    }
    const later = row.repeat === 'once' && !done && row.dueOn !== null && row.dueOn > day
    ;(later ? upcoming : today).push(quest)
  }
  return { today, upcoming }
}

export async function readBalance(env: Env) {
  const points = await env.DB.prepare('SELECT points FROM balance').first<number>('points')
  if (points === null) throw new Error('balance row is missing')
  return points
}

export async function readOccurrence(request: Request): Promise<Occurrence> {
  const fields = await readFields(request)
  const occurrence = {
    questId: integer(fields.questId, 'รหัสภารกิจ', 1, Number.MAX_SAFE_INTEGER),
    occurrenceDate: date(fields.occurrenceDate, 'รอบภารกิจ'),
    attempt: integer(fields.attempt, 'ครั้งที่', 1, 1_000_000),
  }
  if (request.headers.get('Idempotency-Key') !== occurrenceKey(occurrence)) throw new ApiError(400, 'Idempotency-Key ไม่ตรงกับภารกิจ')
  return occurrence
}

export async function completeQuest(request: Request, env: Env) {
  const occurrence = await readOccurrence(request)
  const { questId, occurrenceDate, attempt } = occurrence
  const { day, now } = await loadToday(env)
  const quest = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM quests WHERE id = ? AND archived_at IS NULL AND deleted_at IS NULL`,
  ).bind(questId).first<QuestRow>()

  let repeated = true
  if (quest && occurrenceOn(day, quest) === occurrenceDate) {
    // An INSERT that selects nothing is not an error and does not roll the batch back,
    // so the ledger row is derived from the completion instead of being written on faith.
    const [completion] = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO completions (quest_id, occurrence_date, attempt, quest_name, points, completed_on, completed_at)
         SELECT id, ?2, ?3, name, points, ?4, ?5 FROM quests
         WHERE id = ?1 AND archived_at IS NULL AND deleted_at IS NULL
           AND ?3 = 1 + (SELECT COUNT(*) FROM completions WHERE quest_id = ?1 AND occurrence_date = ?2)
         ON CONFLICT DO NOTHING`,
      ).bind(questId, occurrenceDate, attempt, day, now),
      env.DB.prepare(
        `INSERT INTO ledger (delta, reason, ref_id, idempotency_key, created_at)
         SELECT points, 'quest', id, ?4, ?5 FROM completions
         WHERE quest_id = ?1 AND occurrence_date = ?2 AND attempt = ?3 AND undone_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM ledger WHERE idempotency_key = ?4)`,
      ).bind(questId, occurrenceDate, attempt, occurrenceKey(occurrence), now),
      syncDoneOn(env, questId),
    ])
    repeated = completion!.meta.changes === 0
  }
  const saved = await env.DB.prepare(
    `SELECT id, points FROM completions WHERE quest_id = ? AND occurrence_date = ? AND attempt = ? AND undone_at IS NULL`,
  ).bind(questId, occurrenceDate, attempt).first<{ id: number; points: number }>()
  if (!saved) throw new ApiError(409, 'รายการนี้เก่าไปแล้ว โหลดใหม่แล้วลองอีกครั้ง')
  return { completionId: saved.id, points: saved.points, balance: await readBalance(env), repeated }
}

export async function undoCompletion(env: Env, id: number, completedAfter = 0) {
  const now = Date.now()
  const completion = await env.DB.prepare(
    'SELECT quest_id AS questId, points, completed_at AS completedAt, undone_at AS undoneAt FROM completions WHERE id = ?',
  ).bind(id).first<{ questId: number; points: number; completedAt: number; undoneAt: number | null }>()
  if (!completion) throw new ApiError(404, 'ไม่พบรายการนี้')
  if (completion.undoneAt === null && completion.completedAt < completedAfter) throw new ApiError(409, 'เกิน 5 นาทีแล้ว ยกเลิกได้จากเว็บ')
  try {
    await env.DB.batch([
      env.DB.prepare('UPDATE completions SET undone_at = ? WHERE id = ? AND undone_at IS NULL').bind(now, id),
      env.DB.prepare(
        `INSERT INTO ledger (delta, reason, ref_id, idempotency_key, created_at)
         SELECT -points, 'undo', id, 'undo:' || id, ?2 FROM completions
         WHERE id = ?1 AND undone_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ledger WHERE idempotency_key = 'undo:' || completions.id)`,
      ).bind(id, now),
      syncDoneOn(env, completion.questId),
    ])
  } catch (error) {
    throw await shortOfPoints(env, error, completion.points, 'ยกเลิกไม่ได้')
  }
  return { points: completion.points, balance: await readBalance(env) }
}

export async function shortOfPoints(env: Env, error: unknown, needed: number, prefix: string) {
  if (!violates(error, 'points_not_negative')) return error
  const missing = needed - await readBalance(env)
  return new ApiError(409, `${prefix} ขาดอีก ${missing} แต้ม`, { missing })
}
