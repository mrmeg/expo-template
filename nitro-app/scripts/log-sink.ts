/**
 * The build machine's end of `rn/debug.ts`: `bun scripts/log-sink.ts <file>`.
 *
 * Appends what the app's `dbg()` posts to the file, each line under the
 * platform that sent it, and hands the app the commands posted to `/cmd`,
 * one per poll:
 *
 *   curl -d 'push /components/button' localhost:8091/cmd
 *   curl -d 'back' 'localhost:8091/cmd?to=android'
 *
 * A command with no `to` goes to both platforms' apps.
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
const PLATFORMS = ['ios', 'android'] as const
const commands: Record<string, string[]> = { ios: [], android: [] }

Bun.serve({
  port: port,
  hostname: '0.0.0.0',
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/cmd') {
      if (request.method === 'POST') {
        const to = url.searchParams.get('to')
        const command = (await request.text()).trim()
        for (const platform of PLATFORMS) {
          if (to === null || to === platform) commands[platform]?.push(command)
        }
        return new Response('queued\n')
      }
      return new Response(commands[url.searchParams.get('from') ?? 'ios']?.shift() ?? '')
    }
    const from = url.searchParams.get('from')
    const label = from === null ? '' : `[${from}] `
    const lines = (await request.text()).split('\n').map(line => label + line)
    appendFileSync(file, `${lines.join('\n')}\n`)
    return new Response('ok')
  },
})
console.log(`Appending app log lines to ${file}; commands at http://localhost:${port}/cmd`)
