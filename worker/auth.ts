import { ApiError, readFields } from './http'

const COOKIE = '__Host-session'
const SESSION_SECONDS = 90 * 24 * 60 * 60
const WINDOW = 15 * 60_000
const TRIES_PER_IP = 5
const TRIES_IN_TOTAL = 50

const encoder = new TextEncoder()
const hex = (bytes: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (value: string) => Uint8Array.from(value.match(/../g) ?? [], (pair) => parseInt(pair, 16))
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)))
// Tokens carry 256 random bits, so one fast hash is enough to make a leaked table useless.
const tokenHash = async (token: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(token)))

async function passwordMatches(password: string, stored: string) {
  const [scheme, iterations, salt, expected] = stored.split(':')
  if (scheme !== 'pbkdf2' || !iterations || !salt || !expected) throw new Error('PASSWORD_HASH is malformed')
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const actual = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(salt), iterations: Number(iterations) }, key, 256)
  const wanted = fromHex(expected)
  return wanted.byteLength === actual.byteLength && crypto.subtle.timingSafeEqual(actual, wanted)
}

export async function login(request: Request, env: Env) {
  const { password } = await readFields(request)
  if (typeof password !== 'string' || !password || password.length > 200) throw new ApiError(400, 'ใส่รหัสผ่านก่อน')
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local'
  const now = Date.now()
  // The try is counted before the password is checked, so parallel guesses cannot slip under the limit.
  const [, counted] = await env.DB.batch([
    env.DB.prepare('DELETE FROM login_attempts WHERE at <= ?').bind(now - WINDOW),
    env.DB.prepare(
      `INSERT INTO login_attempts (ip, at) SELECT ?1, ?2
       WHERE (SELECT COUNT(*) FROM login_attempts WHERE ip = ?1) < ?3 AND (SELECT COUNT(*) FROM login_attempts) < ?4`,
    ).bind(ip, now, TRIES_PER_IP, TRIES_IN_TOTAL),
  ])
  if (counted!.meta.changes === 0) throw new ApiError(429, 'ลองหลายครั้งเกินไป รอ 15 นาทีแล้วลองใหม่')
  if (!(await passwordMatches(password, env.PASSWORD_HASH))) throw new ApiError(401, 'รหัสผ่านไม่ถูกต้อง')

  const token = randomToken()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)').bind(await tokenHash(token), now + SESSION_SECONDS * 1000),
  ])
  return sessionResponse(token, SESSION_SECONDS)
}

const sessionResponse = (token: string, seconds: number) => Response.json({ ok: true }, {
  headers: { 'Set-Cookie': `${COOKIE}=${token}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict` },
})

const sessionToken = (request: Request) =>
  request.headers.get('Cookie')?.split(/;\s*/).find((pair) => pair.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)

export async function requireSession(request: Request, env: Env) {
  const token = sessionToken(request)
  const found = token && await env.DB.prepare('SELECT 1 AS ok FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await tokenHash(token), Date.now()).first('ok')
  if (!found) throw new ApiError(401, 'ล็อกอินก่อน')
  const origin = request.headers.get('Origin')
  if (request.method !== 'GET' && origin !== null && origin !== new URL(request.url).origin) throw new ApiError(403, 'คำขอมาจากเว็บอื่น')
}

export async function logout(request: Request, env: Env) {
  const token = sessionToken(request)
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await tokenHash(token)).run()
  return sessionResponse('', 0)
}

export async function requireWidgetToken(request: Request, env: Env) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]
  const found = token && await env.DB.prepare('SELECT 1 AS ok FROM widget_token WHERE token_hash = ?').bind(await tokenHash(token)).first('ok')
  if (!found) throw new ApiError(401, 'token ใช้ไม่ได้ สร้างใหม่จากหน้าตั้งค่า')
}

export async function widgetTokenStatus(env: Env) {
  return { createdAt: await env.DB.prepare('SELECT created_at FROM widget_token').first<number>('created_at') }
}

export async function issueWidgetToken(env: Env) {
  const token = randomToken()
  const createdAt = Date.now()
  await env.DB.prepare('INSERT OR REPLACE INTO widget_token (id, token_hash, created_at) VALUES (1, ?, ?)').bind(await tokenHash(token), createdAt).run()
  return { token, createdAt }
}

export async function revokeWidgetToken(env: Env) {
  await env.DB.prepare('DELETE FROM widget_token').run()
}
