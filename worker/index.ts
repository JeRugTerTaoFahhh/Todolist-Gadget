import { issueWidgetToken, login, logout, requireSession, requireWidgetToken, revokeWidgetToken, widgetTokenStatus } from './auth'
import { exportTables, importTables, putImportPart } from './backup'
import { ApiError, integer, readFields } from './http'
import { dashboard, history, widgetSummary } from './overview'
import { completeQuest, createQuest, deleteQuest, listQuests, orderQuests, undoCompletion, updateQuest } from './quests'
import {
  createReward, deleteImage, deleteReward, estimate, getImage, listBag, listRewards, putImage, redeem, refund, setGoal, updateReward, useRedemption,
} from './rewards'
import { loadSettings, updateSettings } from './settings'

type Call = { request: Request; env: Env; id: number; query: URLSearchParams }
type Handler = (call: Call) => unknown

const WIDGET_UNDO_WINDOW = 5 * 60_000

const publicRoutes: Record<string, Handler> = {
  'POST /api/login': ({ request, env }) => login(request, env),
}

const widgetRoutes: Record<string, Handler> = {
  'GET /api/widget/summary': ({ env }) => widgetSummary(env),
  'POST /api/widget/complete': ({ request, env }) => completeQuest(request, env),
  'POST /api/widget/undo': async ({ request, env }) => {
    const { completionId } = await readFields(request)
    return undoCompletion(env, integer(completionId, 'รหัสรายการ', 1, Number.MAX_SAFE_INTEGER), Date.now() - WIDGET_UNDO_WINDOW)
  },
}

const webRoutes: Record<string, Handler> = {
  'POST /api/logout': ({ request, env }) => logout(request, env),
  'GET /api/dashboard': ({ env }) => dashboard(env),
  'GET /api/history': ({ env, query }) => history(env, query),

  'GET /api/quests': ({ env }) => listQuests(env),
  'POST /api/quests': ({ request, env }) => createQuest(request, env),
  'PUT /api/quests/order': ({ request, env }) => orderQuests(request, env),
  'PATCH /api/quests/:id': ({ request, env, id }) => updateQuest(request, env, id),
  'DELETE /api/quests/:id': ({ env, id }) => deleteQuest(env, id),
  'POST /api/completions': ({ request, env }) => completeQuest(request, env),
  'POST /api/completions/:id/undo': ({ env, id }) => undoCompletion(env, id),

  'GET /api/rewards': ({ env }) => listRewards(env),
  'POST /api/rewards': ({ request, env }) => createReward(request, env),
  'GET /api/rewards/estimate': ({ env, query }) => estimate(env, Number(query.get('price'))),
  'PATCH /api/rewards/:id': ({ request, env, id }) => updateReward(request, env, id),
  'DELETE /api/rewards/:id': ({ env, id }) => deleteReward(env, id),
  'GET /api/rewards/:id/image': ({ env, id }) => getImage(env, id),
  'PUT /api/rewards/:id/image': ({ request, env, id }) => putImage(request, env, id),
  'DELETE /api/rewards/:id/image': ({ env, id }) => deleteImage(env, id),
  'PUT /api/goal': ({ request, env }) => setGoal(request, env),
  'GET /api/redemptions': ({ env }) => listBag(env),
  'POST /api/redemptions': ({ request, env }) => redeem(request, env),
  'POST /api/redemptions/:id/use': ({ env, id }) => useRedemption(env, id),
  'POST /api/redemptions/:id/refund': ({ env, id }) => refund(env, id),

  'GET /api/settings': ({ env }) => loadSettings(env),
  'PATCH /api/settings': ({ request, env }) => updateSettings(request, env),
  'GET /api/widget-token': ({ env }) => widgetTokenStatus(env),
  'POST /api/widget-token': ({ env }) => issueWidgetToken(env),
  'DELETE /api/widget-token': ({ env }) => revokeWidgetToken(env),
  'GET /api/backup': ({ env }) => exportTables(env),
  'PUT /api/backup/parts/:id': ({ request, env, id }) => putImportPart(request, env, id),
  'POST /api/backup/import': ({ env }) => importTables(env),
}

async function handle(request: Request, env: Env) {
  const { pathname, searchParams } = new URL(request.url)
  const id = Number(pathname.match(/\/(\d{1,15})(?=\/|$)/)?.[1] ?? 0)
  const route = `${request.method} ${pathname.replace(/\/\d{1,15}(?=\/|$)/, '/:id')}`

  let handler = publicRoutes[route]
  if (!handler && pathname.startsWith('/api/widget/')) {
    await requireWidgetToken(request, env)
    handler = widgetRoutes[route]
  } else if (!handler) {
    await requireSession(request, env)
    handler = webRoutes[route]
  }
  if (!handler) throw new ApiError(404, 'ไม่พบ')
  const result = await handler({ request, env, id, query: searchParams })
  if (result instanceof Response) return result
  return result === undefined ? new Response(null, { status: 204 }) : Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env)
    } catch (error) {
      if (error instanceof ApiError) return Response.json({ message: error.message, ...error.details }, { status: error.status })
      console.error(error)
      return Response.json({ message: 'ระบบมีปัญหา ลองใหม่อีกครั้ง' }, { status: 500 })
    }
  },
} satisfies ExportedHandler<Env>
