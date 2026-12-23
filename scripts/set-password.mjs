import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { stdin, stdout } from 'node:process'
import { createInterface } from 'node:readline/promises'

// Workers Free allows 10 ms of CPU per request, which rules out the usual several hundred thousand rounds.
const ITERATIONS = 25_000
const MIN_LENGTH = 12
const FILE = new URL('../.dev.vars', import.meta.url)

const prompt = createInterface({ input: stdin, output: stdout })
const typed = (await prompt.question(`รหัสผ่านใหม่ อย่างน้อย ${MIN_LENGTH} ตัว (กด Enter ให้สุ่มให้): `)).trim()
prompt.close()
if (typed && typed.length < MIN_LENGTH) {
  console.error(`สั้นไป ต้องมีอย่างน้อย ${MIN_LENGTH} ตัว`)
  process.exit(1)
}
const password = typed || randomBytes(12).toString('base64url')
const salt = randomBytes(16)
const hash = pbkdf2Sync(password, salt, ITERATIONS, 32, 'sha256')
const line = `PASSWORD_HASH=pbkdf2:${ITERATIONS}:${salt.toString('hex')}:${hash.toString('hex')}`
const others = existsSync(FILE) ? readFileSync(FILE, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('PASSWORD_HASH=')) : []
writeFileSync(FILE, [...others, line, ''].join('\n'))
if (!typed) console.log(`รหัสผ่านของคุณ: ${password}\nจดไว้ จะไม่แสดงอีก`)
console.log('บันทึก hash ลง .dev.vars แล้ว')
