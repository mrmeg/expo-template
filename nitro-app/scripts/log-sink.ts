/**
 * Appends what the app's `dbg()` posts to a file: `bun scripts/log-sink.ts <file>`.
 * See `rn/debug.ts`.
 */
import { appendFileSync } from 'node:fs'

const file = process.argv[2]
if (file === undefined) {
  console.error('Usage: bun scripts/log-sink.ts <file>')
  process.exit(1)
}

Bun.serve({
  port: 8099,
  hostname: '0.0.0.0',
  async fetch(request) {
    appendFileSync(file, `${await request.text()}\n`)
    return new Response('ok')
  },
})
console.log(`Appending app log lines to ${file}`)
