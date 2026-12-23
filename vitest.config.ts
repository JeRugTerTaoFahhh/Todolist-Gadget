import { pbkdf2Sync } from 'node:crypto'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

const salt = '00112233445566778899aabbccddeeff'
const hash = pbkdf2Sync('correct horse battery', Buffer.from(salt, 'hex'), 1000, 32, 'sha256').toString('hex')

export default defineConfig({
  test: { include: ['test/**/*.test.ts'] },
  plugins: [
    {
      name: 'widget-server',
      // Without outlines the widget falls back to text elements, which tests can read. ?drawn keeps the outlines.
      transform: (code, id) => {
        if (!id.includes('/widget/Todolist-Gadget.js')) return
        const served = code.replace("const SERVER = ''", "const SERVER = 'https://todo.test'")
        return id.includes('drawn') ? served : served.replace(/const GLYPHS = \{[\s\S]*?\n\}\n/, 'const GLYPHS = {}\n')
      },
    },
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          PASSWORD_HASH: `pbkdf2:1000:${salt}:${hash}`,
          TEST_MIGRATIONS: await readD1Migrations(`${import.meta.dirname}/migrations`),
        },
      },
    })),
  ],
})
