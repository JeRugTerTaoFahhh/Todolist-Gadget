import type { Dashboard, Goal, HistoryEntry, HistoryPage, LedgerReason, WidgetSummary } from '../shared/api'
import { imageColors, themeColors } from '../shared/theme'
import { ApiError } from './http'
import { todayQuests } from './quests'
import { findReward } from './rewards'
import { addDays, dayOf, levelFor } from './rules'
import { loadSettings, loadToday, type Today } from './settings'

async function readStreak(env: Env, day: string) {
  const streak = await env.DB.prepare(
    `WITH RECURSIVE streak (day) AS (
       SELECT MAX(completed_on) FROM completions WHERE undone_at IS NULL AND completed_on IN (?1, ?2)
       UNION ALL
       SELECT date(day, '-1 day') FROM streak
       WHERE EXISTS (SELECT 1 FROM completions WHERE undone_at IS NULL AND completed_on = date(streak.day, '-1 day'))
     ) SELECT COUNT(day) AS days FROM streak`,
  ).bind(day, addDays(day, -1)).first<number>('days')
  return streak ?? 0
}

async function readGoal(env: Env, rewardId: number | null, balance: number): Promise<Goal | null> {
  if (rewardId === null) return null
  const { id, name, price, icon, imageVersion } = await findReward(env, rewardId)
  return { id, name, price, icon, imageVersion, remaining: Math.max(0, price - balance), progress: Math.min(1, balance / price) }
}

async function overview(env: Env, today: Today) {
  const [quests, totals, streak] = await Promise.all([
    todayQuests(env, today),
    env.DB.prepare('SELECT points, xp FROM balance').first<{ points: number; xp: number }>(),
    readStreak(env, today.day),
  ])
  if (!totals) throw new Error('balance row is missing')
  return {
    day: today.day,
    dayEndsAt: today.endsAt,
    updatedAt: today.now,
    balance: totals.points,
    level: levelFor(totals.xp),
    streak,
    goal: await readGoal(env, today.goalRewardId, totals.points),
    remaining: quests.today.filter((quest) => !quest.done).length,
    quests: quests.today,
    upcoming: quests.upcoming,
    appearance: today.appearance,
  }
}

export async function dashboard(env: Env): Promise<Dashboard> {
  const today = await loadToday(env)
  const days = Array.from({ length: 7 }, (_, i) => addDays(today.day, i - 6))
  const [state, week] = await Promise.all([
    overview(env, today),
    env.DB.prepare(
      'SELECT completed_on AS day, SUM(points) AS points FROM completions WHERE undone_at IS NULL AND completed_on >= ? GROUP BY completed_on',
    ).bind(days[0]).all<{ day: string; points: number }>(),
  ])
  const earned = new Map(week.results.map((row) => [row.day, row.points]))
  return { ...state, week: days.map((day) => ({ day, points: earned.get(day) ?? 0 })) }
}

export async function widgetSummary(env: Env): Promise<WidgetSummary> {
  const { upcoming: _, ...summary } = await overview(env, await loadToday(env))
  return { ...summary, colors: themeColors(summary.appearance), imageColors: imageColors(summary.appearance) }
}

const FILTERS: Record<string, LedgerReason[]> = {
  all: ['quest', 'undo', 'redeem', 'refund'],
  quests: ['quest'],
  rewards: ['redeem'],
  reversals: ['undo', 'refund'],
}
const PAGE = 50

export async function history(env: Env, query: URLSearchParams): Promise<HistoryPage> {
  const type = query.get('type') ?? 'all'
  const reasons = Object.hasOwn(FILTERS, type) ? FILTERS[type] : undefined
  const before = Number(query.get('before') ?? Number.MAX_SAFE_INTEGER)
  if (!reasons || !Number.isSafeInteger(before) || before < 1) throw new ApiError(400, 'ตัวกรองไม่ถูกต้อง')
  const { timezone, dayStart } = await loadSettings(env)
  const { results } = await env.DB.prepare(
    `SELECT l.id, l.delta, l.reason, l.ref_id AS refId, l.created_at AS createdAt,
       COALESCE(c.quest_name, r.reward_name) AS name,
       l.reason = 'quest' AND c.undone_at IS NULL AS canUndo
     FROM ledger l
     LEFT JOIN completions c ON l.reason IN ('quest', 'undo') AND c.id = l.ref_id
     LEFT JOIN redemptions r ON l.reason IN ('redeem', 'refund') AND r.id = l.ref_id
     WHERE l.id < ? AND l.reason IN (${reasons.map(() => '?').join(', ')}) ORDER BY l.id DESC LIMIT ${PAGE + 1}`,
  ).bind(before, ...reasons).all<Omit<HistoryEntry, 'day' | 'canUndo'> & { canUndo: number }>()
  const entries: HistoryEntry[] = results.slice(0, PAGE)
    .map((row) => ({ ...row, canUndo: row.canUndo === 1, day: dayOf(row.createdAt, timezone, dayStart) }))
  return { entries, next: results.length > PAGE ? entries.at(-1)!.id : null, today: dayOf(Date.now(), timezone, dayStart) }
}
