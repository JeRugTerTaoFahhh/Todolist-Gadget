const HOUR = 3_600_000
const DAY = 24 * HOUR
// Bangkok is UTC+7 with no daylight saving, and the day starts at 04:00.
const DAY_SHIFT = (7 - 4) * HOUR
const UNDO_WINDOW = 5 * 60_000

type Occurrence = { questId: number; occurrenceDate: string; attempt: number }
type Quest = { id: number; name: string; points: number; attempt: number; done: number }

const fail = (status: number, message: string) => Response.json({ message }, { status })
const dayOf = (now: number) => new Date(now + DAY_SHIFT).toISOString().slice(0, 10)
const dayEnd = (now: number) => (Math.floor((now + DAY_SHIFT) / DAY) + 1) * DAY - DAY_SHIFT
const keyOf = (o: Occurrence) => `${o.questId}:${o.occurrenceDate}:${o.attempt}`

async function authorized(request: Request, env: Env) {
  const digest = (text: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  const [given, expected] = await Promise.all([
    digest(request.headers.get('Authorization') ?? ''),
    digest(`Bearer ${env.WIDGET_TOKEN}`),
  ])
  return Boolean(env.WIDGET_TOKEN) && crypto.subtle.timingSafeEqual(given, expected)
}

async function readOccurrence(request: Request) {
  const body = await request.json<Record<string, unknown>>().catch(() => null)
  if (!body || !Number.isSafeInteger(body.questId) || !Number.isSafeInteger(body.attempt)) return null
  if (typeof body.occurrenceDate !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(body.occurrenceDate)) return null
  const occurrence = { questId: body.questId, occurrenceDate: body.occurrenceDate, attempt: body.attempt } as Occurrence
  return {
    occurrence,
    mode: body.mode === 'link' ? 'link' : 'action',
    startedAt: Number.isSafeInteger(body.startedAt) ? (body.startedAt as number) : null,
  }
}

const readBalance = async (env: Env) =>
  (await env.DB.prepare('SELECT COALESCE(SUM(points), 0) AS balance FROM completions WHERE undone_at IS NULL').first<number>('balance')) ?? 0

async function summary(url: URL, env: Env, now: number) {
  const day = dayOf(now)
  const quests = env.DB.prepare(
    `SELECT q.id, q.name, q.points, COUNT(c.id) - COUNT(CASE WHEN c.id IS NOT NULL AND c.undone_at IS NULL THEN 1 END) + 1 AS attempt,
       COUNT(CASE WHEN c.id IS NOT NULL AND c.undone_at IS NULL THEN 1 END) AS done
     FROM quests q LEFT JOIN completions c ON c.quest_id = q.id AND c.occurrence_date = ?
     GROUP BY q.id ORDER BY q.id`,
  ).bind(day)
  const [rows, balance] = await Promise.all([quests.all<Quest>(), readBalance(env)])
  const mode = url.searchParams.get('from')
  if (mode === 'link' || mode === 'action') {
    await env.DB.prepare("INSERT INTO events (at, kind, mode) VALUES (?, 'summary', ?)").bind(now, mode).run()
  }
  return Response.json({
    balance,
    occurrenceDate: day,
    dayEndsAt: dayEnd(now),
    updatedAt: now,
    quests: rows.results.map((q) => ({ ...q, done: q.done === 1 })),
  })
}

async function complete(request: Request, env: Env, now: number) {
  const input = await readOccurrence(request)
  if (!input) return fail(400, 'คำขอไม่ถูกต้อง')
  const { occurrence, mode, startedAt } = input
  const key = keyOf(occurrence)
  if (request.headers.get('Idempotency-Key') !== key) return fail(400, 'คำขอไม่ถูกต้อง')

  const replay = () => env.DB.prepare('SELECT points, undone_at FROM completions WHERE idempotency_key = ?').bind(key)
    .first<{ points: number; undone_at: number | null }>()
  if (occurrence.occurrenceDate !== dayOf(now) && !(await replay())) return fail(409, 'ภารกิจนี้เป็นของวันก่อน')

  const inserted = await env.DB.prepare(
    `INSERT INTO completions (quest_id, occurrence_date, attempt, points, completed_at, idempotency_key)
     SELECT id, ?2, ?3, points, ?4, ?5 FROM quests WHERE id = ?1
       AND ?3 = 1 + (SELECT COUNT(*) FROM completions WHERE quest_id = ?1 AND occurrence_date = ?2)
     ON CONFLICT DO NOTHING RETURNING points`,
  ).bind(occurrence.questId, occurrence.occurrenceDate, occurrence.attempt, now, key).first<number>('points')

  if (inserted !== null) {
    await env.DB.prepare("INSERT INTO events (at, kind, mode, quest_id, started_at) VALUES (?, 'complete', ?, ?, ?)")
      .bind(now, mode, occurrence.questId, startedAt).run()
    return Response.json({ points: inserted, balance: await readBalance(env), repeated: false })
  }
  const earlier = await replay()
  if (!earlier || earlier.undone_at !== null) return fail(409, 'ข้อมูลบน widget เก่าไปแล้ว ลองใหม่หลังรีเฟรช')
  return Response.json({ points: earlier.points, balance: await readBalance(env), repeated: true })
}

async function undo(request: Request, env: Env, now: number) {
  const input = await readOccurrence(request)
  if (!input) return fail(400, 'คำขอไม่ถูกต้อง')
  const undone = await env.DB.prepare(
    'UPDATE completions SET undone_at = ?1 WHERE idempotency_key = ?2 AND undone_at IS NULL AND completed_at > ?3 RETURNING points',
  ).bind(now, keyOf(input.occurrence), now - UNDO_WINDOW).first<number>('points')
  if (undone === null) return fail(409, 'ยกเลิกไม่ได้ เกิน 5 นาทีหรือยกเลิกไปแล้ว')
  return Response.json({ points: undone, balance: await readBalance(env) })
}

async function report(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT e.at, e.mode, q.name, e.at - e.started_at AS scriptToSavedMs,
       (SELECT MIN(s.at) FROM events s WHERE s.kind = 'summary' AND s.mode = e.mode AND s.at > e.at) - e.at AS nextWidgetLoadMs
     FROM events e JOIN quests q ON q.id = e.quest_id WHERE e.kind = 'complete' ORDER BY e.at DESC LIMIT 50`,
  ).all()
  return Response.json({ completions: results })
}

async function reset(env: Env) {
  await env.DB.prepare('DELETE FROM completions').run()
  return Response.json({ balance: 0 })
}

export default {
  async fetch(request, env) {
    if (!(await authorized(request, env))) return fail(401, 'token ไม่ถูกต้อง')
    const url = new URL(request.url)
    const now = Date.now()
    switch (`${request.method} ${url.pathname}`) {
      case 'GET /api/widget/summary': return summary(url, env, now)
      case 'POST /api/widget/complete': return complete(request, env, now)
      case 'POST /api/widget/undo': return undo(request, env, now)
      case 'GET /api/trial/report': return report(env)
      case 'POST /api/trial/reset': return reset(env)
      default: return fail(404, 'ไม่พบ')
    }
  },
} satisfies ExportedHandler<Env>
