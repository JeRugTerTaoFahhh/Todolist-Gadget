import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const token = randomBytes(24).toString('base64url')
writeFileSync(new URL('.dev.vars', import.meta.url), `WIDGET_TOKEN=${token}\n`)
console.log(token)
