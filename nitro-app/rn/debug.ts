/**
 * Development log lines, posted to a sink on the build machine.
 *
 * NitroUI's console goes to the device log, which on the iOS simulator is not
 * readable from outside the app. `bun scripts/log-sink.ts <file>` listens on
 * port 8099 and appends what the app posts; with nothing listening the posts
 * fail and are dropped. On Android, forward the port: `adb reverse tcp:8099 tcp:8099`.
 */
const queue: string[] = []
let sending = false

function flush(): void {
  if (sending || queue.length === 0) return
  sending = true
  const body = queue.splice(0, queue.length).join('\n')
  fetch('http://localhost:8099/', { method: 'POST', body: body }).catch(() => {}).finally(() => {
    sending = false
    flush()
  })
}

export function dbg(...parts: unknown[]): void {
  if (!__DEV__) return
  queue.push(parts.map(part => (typeof part === 'string' ? part : JSON.stringify(part))).join(' '))
  flush()
}

function describe(part: unknown): string {
  if (part instanceof Error) return `${part.name}: ${part.message}\n${part.stack ?? ''}`
  if (typeof part === 'string') return part
  try {
    return JSON.stringify(part) ?? String(part)
  } catch {
    return String(part)
  }
}

let mirrored = false

/** Copies `console.warn` and `console.error` to the sink, so errors can be read off the device. */
export function mirrorConsole(): void {
  if (!__DEV__ || mirrored) return
  mirrored = true
  for (const level of ['warn', 'error'] as const) {
    const original = console[level].bind(console)
    console[level] = (...parts: unknown[]) => {
      dbg(`[${level}]`, parts.map(describe).join(' ').slice(0, 4000))
      original(...parts)
    }
  }
}
