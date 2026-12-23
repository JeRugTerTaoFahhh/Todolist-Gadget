import { useEffect, useSyncExternalStore } from 'react'

export class ApiFailure extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

export async function call<T = void>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const file = body instanceof Blob
  let response: Response
  try {
    response = await fetch(path, {
      method,
      headers: { ...(file ? { 'Content-Type': body.type } : {}), ...headers },
      body: body === undefined ? undefined : file ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiFailure(0, method === 'GET' ? 'ต่อเน็ตไม่ได้' : 'ต่อเน็ตไม่ได้ ยังไม่ได้บันทึก')
  }
  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T
  if (response.status === 401 && path !== '/api/login') signedOut()
  const problem = response.headers.get('Content-Type')?.includes('json') ? await response.json() as { message: string } : null
  throw new ApiFailure(response.status, problem?.message ?? 'เซิร์ฟเวอร์มีปัญหา ลองใหม่อีกครั้ง')
}

export const messageOf = (error: unknown) => {
  if (error instanceof ApiFailure) return error.message
  throw error
}

type Entry = { data?: unknown; error?: string }
const EMPTY: Entry = {}
const cache = new Map<string, Entry>()
const listeners = new Set<() => void>()
const watched = new Map<string, number>()

function put(path: string, entry: Entry) {
  cache.set(path, entry)
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const latest = new Map<string, number>()
export async function refresh(path: string) {
  const turn = (latest.get(path) ?? 0) + 1
  latest.set(path, turn)
  let entry: Entry
  try {
    entry = { data: await call<unknown>('GET', path) }
  } catch (error) {
    entry = { data: cache.get(path)?.data, error: messageOf(error) }
  }
  if (latest.get(path) === turn) put(path, entry)
}

export const setCached = <T>(path: string, data: T) => {
  latest.set(path, (latest.get(path) ?? 0) + 1)
  put(path, { data })
}

export function useResource<T>(path: string) {
  const entry = useSyncExternalStore(subscribe, () => cache.get(path) ?? EMPTY)
  useEffect(() => {
    watched.set(path, (watched.get(path) ?? 0) + 1)
    void refresh(path)
    return () => { watched.set(path, watched.get(path)! - 1) }
  }, [path])
  return entry as { data?: T; error?: string }
}

export function refreshVisible() {
  for (const [path, count] of watched) if (count > 0) void refresh(path)
}

let signedIn = localStorage.getItem('signed-in') === '1'
function setSignedIn(value: boolean) {
  signedIn = value
  if (value) localStorage.setItem('signed-in', '1')
  else localStorage.removeItem('signed-in')
  cache.clear()
  for (const listener of listeners) listener()
}
const signedOut = () => { if (signedIn) setSignedIn(false) }
export const useSignedIn = () => useSyncExternalStore(subscribe, () => signedIn)

export async function login(password: string) {
  await call('POST', '/api/login', { password })
  setSignedIn(true)
}
export async function logout() {
  await call('POST', '/api/logout')
  setSignedIn(false)
}
