/**
 * The build machine's end of `rn/debug.ts`: `bun scripts/log-sink.ts <file>`.
 *
 * Appends what the app's `dbg()` posts to the file, and hands the app the
 * commands posted to `/cmd`, one per poll:
 *
 *   curl -d 'push /components/button' localhost:8091/cmd
 *   curl -d 'back' localhost:8091/cmd
 *
 * The port is the dev server's plus ten, read from `NITRO_DEV_SERVER_URL` as
 * the bundler reads it (8081 by default, so 8091).
 */
import { appendFileSync } from 'node:fs'

const file = process.argv[2]
if (file === undefined) {
  console.error('Usage: bun scripts/log-sink.ts <file>')
  process.exit(1)
}

const port = Number(new URL(process.env.NITRO_DEV_SERVER_URL ?? 'http://localhost:8081').port) + 10
const commands: string[] = []

Bun.serve({
  port: port,
  hostname: '0.0.0.0',
  async fetch(request) {
    const path = new URL(request.url).pathname
    if (path === '/cmd') {
      if (request.method === 'POST') {
        commands.push((await request.text()).trim())
        return new Response('queued\n')
      }
      return new Response(commands.shift() ?? '')
    }
    appendFileSync(file, `${await request.text()}\n`)
    return new Response('ok')
  },
})
console.log(`Appending app log lines to ${file}; commands at http://localhost:${port}/cmd`)
