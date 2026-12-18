/**
 * Development log lines, posted to a sink on the build machine.
 *
 * NitroUI's console goes to the device log, which on the iOS simulator is not
 * readable from outside the app. `bun scripts/log-sink.ts <file>` listens on
 * the dev server's port plus ten (8091 for the default 8081) and appends what
 * the app posts, each line under its platform; with nothing listening the posts
 * fail and are dropped. On Android, forward that port too: `adb reverse tcp:8091 tcp:8091`.
 *
 * The sink also carries commands the other way (`onDevCommand`), so a screen
 * can be opened from the shell without a link, which the iOS simulator asks
 * about before it opens one.
 */
import { Platform } from 'nitro-ui-core'
import sink from 'virtual:dev-sink'

/** Which app this is, so the sink can label its lines and address a command to one platform. */
const from = `?from=${Platform.OS}`

const queue: string[] = []
let sending = false

function flush(): void {
  if (sending || queue.length === 0) return
  sending = true
  const body = queue.splice(0, queue.length).join('\n')
  fetch(`${sink}/${from}`, { method: 'POST', body: body }).catch(() => {}).finally(() => {
    sending = false
    flush()
  })
}

export function dbg(...parts: unknown[]): void {
  if (!__DEV__) return
  queue.push(parts.map(describe).join(' '))
  flush()
}

/**
 * A short picture of a value. `JSON.stringify` is not safe here: a React
 * element or a navigation object reaches most of the app, and serializing one
 * ran Hermes out of memory.
 */
function sketch(value: unknown, depth: number): string {
  if (typeof value === 'string') return depth === 0 ? value : JSON.stringify(value.length > 200 ? `${value.slice(0, 200)}…` : value)
  if (value === null || typeof value !== 'object') return typeof value === 'function' ? '[function]' : String(value)
  if (value instanceof Error) return `${value.name}: ${value.message}\n${value.stack ?? ''}`
  if (depth >= 2) return Array.isArray(value) ? `[${value.length} items]` : '{…}'
  if (Array.isArray(value)) {
    const items = value.slice(0, 10).map(item => sketch(item, depth + 1))
    return `[${items.join(', ')}${value.length > 10 ? ', …' : ''}]`
  }
  const keys = Object.keys(value)
  const fields = keys.slice(0, 12).map(key => `${key}: ${sketch((value as Record<string, unknown>)[key], depth + 1)}`)
  return `{ ${fields.join(', ')}${keys.length > 12 ? ', …' : ''} }`
}

function describe(part: unknown): string {
  try {
    return sketch(part, 0)
  } catch {
    return '[unreadable]'
  }
}

let guarded = false

/**
 * Makes `console` safe to call with any value, and in development copies
 * warnings and errors to the sink.
 *
 * NitroUI 0.6.1's console serializes each argument whole. A React element, a
 * navigation object or a native view reaches most of the app, and serializing
 * one aborts the process when Hermes runs out of memory. So every argument is
 * reduced to a short picture first.
 */
export function guardConsole(): void {
  if (guarded) return
  guarded = true
  const host = console as unknown as Record<string, ((...parts: unknown[]) => void) | undefined>
  for (const level of ['log', 'info', 'debug', 'warn', 'error', 'trace']) {
    // NitroUI's Android console has no `debug` or `trace`.
    const write = host[level]
    if (typeof write !== 'function') continue
    const original = write.bind(console)
    const mirrors = __DEV__ && (level === 'warn' || level === 'error')
    host[level] = (...parts: unknown[]) => {
      const line = parts.map(describe).join(' ').slice(0, 4000)
      if (mirrors) dbg(`[${level}]`, line)
      original(line)
    }
  }
}

const commands = new Map<string, (argument: string) => void>()

/** Names a command the build machine can send: `curl -d '<name> <argument>' localhost:<sink port>/cmd`. */
export function onDevCommand(name: string, run: (argument: string) => void): void {
  commands.set(name, run)
}

let listening = false

/** Polls the sink for commands. Slows down while nothing answers. */
export function listenForDevCommands(): void {
  if (!__DEV__ || listening) return
  listening = true
  const poll = (): void => {
    fetch(`${sink}/cmd${from}`)
      .then(response => response.text())
      .then(line => {
        const space = line.indexOf(' ')
        const name = space === -1 ? line : line.slice(0, space)
        if (name !== '') {
          const run = commands.get(name)
          if (run === undefined) dbg(`[dev] no command named ${name}`)
          else run(space === -1 ? '' : line.slice(space + 1).trim())
        }
        setTimeout(poll, 250)
      })
      .catch(() => {
        setTimeout(poll, 5000)
      })
  }
  poll()
}
