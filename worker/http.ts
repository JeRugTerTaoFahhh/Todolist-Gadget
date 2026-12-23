export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly details: Record<string, unknown> = {}) {
    super(message)
  }
}

export type Fields = Record<string, unknown>
const LIMIT = 16_384

export async function readFields(request: Request): Promise<Fields> {
  const body = await request.text()
  if (body.length > LIMIT) throw new ApiError(413, 'ข้อมูลใหญ่เกินไป')
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    throw new ApiError(400, 'รูปแบบข้อมูลไม่ถูกต้อง')
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new ApiError(400, 'รูปแบบข้อมูลไม่ถูกต้อง')
  return value as Fields
}

export function integer(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new ApiError(400, `${label}ต้องเป็นจำนวนเต็ม ${min}–${max}`)
  }
  return value
}

export function text(value: unknown, label: string, max: number): string {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) throw new ApiError(400, `ใส่${label}ก่อน`)
  if (trimmed.length > max) throw new ApiError(400, `${label}ยาวเกิน ${max} ตัวอักษร`)
  return trimmed
}

export const optionalText = (value: unknown, label: string, max: number) =>
  value === null || value === undefined || value === '' ? null : text(value, label, max)

export function date(value: unknown, label: string): string {
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)) {
    const time = Date.parse(`${value}T00:00:00Z`)
    if (!Number.isNaN(time) && new Date(time).toISOString().startsWith(value)) return value
  }
  throw new ApiError(400, `${label}ไม่ใช่วันที่ที่ถูกต้อง`)
}

export function oneOf<T extends string>(value: unknown, label: string, options: readonly T[]): T {
  const found = options.find((option) => option === value)
  if (found === undefined) throw new ApiError(400, `${label}ไม่ถูกต้อง`)
  return found
}

export function boolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new ApiError(400, `${label}ไม่ถูกต้อง`)
  return value
}

export function violates(error: unknown, constraint: string) {
  return error instanceof Error && error.message.includes(`CHECK constraint failed: ${constraint}`)
}
