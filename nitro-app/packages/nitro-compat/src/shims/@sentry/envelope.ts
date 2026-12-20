/**
 * Sentry HTTP Envelope protocol client for NitroUI.
 *
 * Parses DSNs, normalizes Hermes/V8/JSC stack traces, formats Sentry Envelope
 * payloads, and delivers them over `fetch` with in-flight caps and rate limits
 * so crash reporting never blocks the UI thread or loops on errors.
 */

export const SDK_NAME = 'sentry.javascript.react-native'
export const SDK_VERSION = '0.1.0'

export type SentrySeverityLevel = 'fatal' | 'error' | 'warning' | 'log' | 'info' | 'debug'

export interface SentryUser {
  id?: string | number
  username?: string
  email?: string
  ip_address?: string
  [key: string]: unknown
}

export interface SentryBreadcrumb {
  type?: string
  level?: SentrySeverityLevel
  event_id?: string
  category?: string
  message?: string
  data?: Record<string, unknown>
  timestamp?: number
}

export interface SentryStackFrame {
  filename: string
  function: string
  lineno?: number
  colno?: number
  in_app?: boolean
}

export interface SentryExceptionValue {
  type: string
  value: string
  stacktrace?: { frames: SentryStackFrame[] }
  mechanism?: { type: string; handled: boolean }
}

export interface SentryEvent {
  event_id: string
  timestamp: number
  platform: 'javascript'
  level?: SentrySeverityLevel
  release?: string
  dist?: string
  environment?: string
  sdk?: { name: string; version: string }
  user?: SentryUser
  tags?: Record<string, string>
  contexts?: Record<string, Record<string, unknown>>
  extra?: Record<string, unknown>
  breadcrumbs?: { values: SentryBreadcrumb[] }
  exception?: { values: SentryExceptionValue[] }
  message?: string
  fingerprint?: string[]
}

export interface ParsedDsn {
  dsn: string
  protocol: 'http:' | 'https:'
  publicKey: string
  secretKey?: string
  host: string
  port?: string
  pathPrefix: string
  projectId: string
  envelopeUrl: string
  authHeader: string
}

// --- DSN parsing ---------------------------------------------------------------------------------

const DSN_REGEX = /^(https?):\/\/([^:@/\s]+)(?::([^@/\s]+))?@([^:/\s]+)(?::(\d+))?(\/.*)?$/

export function parseDsn(raw: string | undefined | null): ParsedDsn | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed === '') return null

  const match = DSN_REGEX.exec(trimmed)
  if (match === null) return null

  const protocol = `${match[1]!.toLowerCase()}:` as 'http:' | 'https:'
  const publicKey = match[2]!
  const secretKey = match[3] || undefined
  const host = match[4]!
  const port = match[5] || undefined
  const rawPath = (match[6] ?? '').replace(/\/+$/, '')

  const segments = rawPath.split('/').filter(Boolean)
  if (segments.length === 0) return null

  const projectId = segments.pop()!
  if (!/^\d+$/.test(projectId)) return null

  const pathPrefix = segments.length > 0 ? `/${segments.join('/')}` : ''
  const hostWithPort = port ? `${host}:${port}` : host
  const envelopeUrl = `${protocol}//${hostWithPort}${pathPrefix}/api/${projectId}/envelope/`

  const authParts = [
    'sentry_version=7',
    `sentry_client=${SDK_NAME}/${SDK_VERSION}`,
    `sentry_key=${publicKey}`,
  ]
  if (secretKey !== undefined) authParts.push(`sentry_secret=${secretKey}`)

  return {
    dsn: trimmed,
    protocol,
    publicKey,
    secretKey,
    host,
    port,
    pathPrefix,
    projectId,
    envelopeUrl,
    authHeader: `Sentry ${authParts.join(', ')}`,
  }
}

// --- Event ID, UTF-8 byte length, safe JSON ------------------------------------------------------

export function generateEventId(): string {
  const bytes = new Uint8Array(16)
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto
  if (typeof cryptoObj?.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes)
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  // UUID v4 version & variant bits
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  let hex = ''
  for (let i = 0; i < 16; i++) {
    hex += bytes[i]!.toString(16).padStart(2, '0')
  }
  return hex
}

export function utf8ByteLength(text: string): number {
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code < 0x80) {
      bytes += 1
    } else if (code < 0x800) {
      bytes += 2
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4
        i++
      } else {
        bytes += 3
      }
    } else {
      bytes += 3
    }
  }
  return bytes
}

export function safeJsonStringify(value: unknown): string {
  const seen = new WeakSet<object>()
  return JSON.stringify(value, (_key, current: unknown) => {
    if (typeof current === 'bigint') return current.toString()
    if (current !== null && typeof current === 'object') {
      if (seen.has(current)) return '[Circular]'
      seen.add(current)
    }
    return current
  })
}

// --- Stack trace parsing (Hermes, V8/Bun, JavaScriptCore) ----------------------------------------

function isInApp(filename: string): boolean {
  if (filename === '' || filename === '[native code]' || filename === '<anonymous>') return false
  if (filename.includes('node_modules/') || filename.includes('node_modules\\')) return false
  if (filename.startsWith('node:') || filename.startsWith('native:')) return false
  return true
}

function makeFrame(
  func: string,
  filename: string,
  lineno?: number,
  colno?: number,
): SentryStackFrame {
  const cleanFilename = filename.trim() || '<anonymous>'
  const cleanFunc = func.trim() || '<anonymous>'
  const frame: SentryStackFrame = {
    filename: cleanFilename,
    function: cleanFunc,
    in_app: isInApp(cleanFilename),
  }
  if (lineno !== undefined && Number.isFinite(lineno)) frame.lineno = lineno
  if (colno !== undefined && Number.isFinite(colno)) frame.colno = colno
  return frame
}

// Hermes: `at funcName (address at main.hbc:1:12345)` or `at funcName (main.hbc:1:12345)`
const HERMES_ADDRESS_RE = /^\s*at\s+(?:async\s+)?(.+?)\s+\(address at\s+(.+?):(\d+):(\d+)\)\s*$/
// V8 / Hermes / Bun with function: `at funcName (file:line:col)` or `at funcName (file:line)`
const V8_FN_RE = /^\s*at\s+(?:async\s+)?(.+?)\s+\((.+?):(\d+)(?::(\d+))?\)\s*$/
// V8 / Hermes native: `at funcName (native)` or `at funcName ([native code])`
const V8_NATIVE_RE = /^\s*at\s+(?:async\s+)?(.+?)\s+\((?:native|\[native code\])\)\s*$/
// V8 / Hermes anonymous: `at file:line:col` or `at address at file:line:col`
const V8_ANON_RE = /^\s*at\s+(?:address at\s+)?(.+?):(\d+)(?::(\d+))?\s*$/
// JSC / Safari: `funcName@file:line:col` or `@file:line:col`
const JSC_RE = /^\s*(.*?)@(.+?):(\d+)(?::(\d+))?\s*$/
// JSC native: `funcName@[native code]`
const JSC_NATIVE_RE = /^\s*(.*?)@\[native code\]\s*$/

export function parseStackTrace(stack?: string): SentryStackFrame[] {
  if (typeof stack !== 'string' || stack.trim() === '') return []

  const frames: SentryStackFrame[] = []
  for (const rawLine of stack.split('\n')) {
    const line = rawLine.trim()
    if (line === '') continue

    let match = HERMES_ADDRESS_RE.exec(line)
    if (match !== null) {
      frames.push(makeFrame(match[1]!, match[2]!, Number(match[3]), Number(match[4])))
      continue
    }

    match = V8_FN_RE.exec(line)
    if (match !== null) {
      frames.push(makeFrame(match[1]!, match[2]!, Number(match[3]), match[4] ? Number(match[4]) : undefined))
      continue
    }

    match = V8_NATIVE_RE.exec(line)
    if (match !== null) {
      frames.push(makeFrame(match[1]!, '[native code]'))
      continue
    }

    match = V8_ANON_RE.exec(line)
    if (match !== null) {
      frames.push(makeFrame('<anonymous>', match[1]!, Number(match[2]), match[3] ? Number(match[3]) : undefined))
      continue
    }

    match = JSC_RE.exec(line)
    if (match !== null) {
      frames.push(
        makeFrame(
          match[1]! || '<anonymous>',
          match[2]!,
          Number(match[3]),
          match[4] ? Number(match[4]) : undefined,
        ),
      )
      continue
    }

    match = JSC_NATIVE_RE.exec(line)
    if (match !== null) {
      frames.push(makeFrame(match[1]! || '<anonymous>', '[native code]'))
    }
  }

  // Sentry expects frames ordered oldest-to-newest (call site first, throw site last).
  return frames.reverse()
}

export function normalizeException(
  error: unknown,
  mechanism: { type: string; handled: boolean } = { type: 'generic', handled: true },
): SentryExceptionValue {
  if (error instanceof Error) {
    const frames = parseStackTrace(error.stack)
    return {
      type: error.name || 'Error',
      value: error.message || String(error),
      ...(frames.length > 0 ? { stacktrace: { frames } } : null),
      mechanism,
    }
  }
  if (error !== null && typeof error === 'object') {
    const record = error as Record<string, unknown>
    const type = typeof record.name === 'string' && record.name !== '' ? record.name : 'Error'
    const value =
      typeof record.message === 'string' && record.message !== ''
        ? record.message
        : safeJsonStringify(record)
    const frames = typeof record.stack === 'string' ? parseStackTrace(record.stack) : []
    return {
      type,
      value,
      ...(frames.length > 0 ? { stacktrace: { frames } } : null),
      mechanism,
    }
  }
  return {
    type: 'Error',
    value: typeof error === 'string' ? error : String(error),
    mechanism,
  }
}

// --- Envelope formatting -------------------------------------------------------------------------

export function buildEventEnvelope(event: SentryEvent, dsn: ParsedDsn): string {
  const envelopeHeader = safeJsonStringify({
    event_id: event.event_id,
    sent_at: new Date().toISOString(),
    dsn: dsn.dsn,
    sdk: event.sdk ?? { name: SDK_NAME, version: SDK_VERSION },
  })
  const payload = safeJsonStringify(event)
  const itemHeader = safeJsonStringify({
    type: 'event',
    content_type: 'application/json',
    length: utf8ByteLength(payload),
  })
  return `${envelopeHeader}\n${itemHeader}\n${payload}`
}

// --- HTTP Transport with rate limiting & in-flight cap -------------------------------------------

export interface EnvelopeTransportOptions {
  maxInFlight?: number
  maxEventsPerWindow?: number
  windowMs?: number
  fetchImpl?: typeof fetch
}

export interface EnvelopeTransport {
  send(event: SentryEvent): Promise<boolean>
  flush(timeoutMs?: number): Promise<boolean>
  close(timeoutMs?: number): Promise<boolean>
}

function parseRetryDelayMs(headers: { get(name: string): string | null }): number {
  const rateLimits = headers.get('x-sentry-rate-limits')
  if (rateLimits) {
    let maxSeconds = 0
    for (const part of rateLimits.split(',')) {
      const [rawSeconds, rawCategories] = part.trim().split(':')
      const categories = (rawCategories ?? '').split(';').filter(Boolean)
      if (categories.length === 0 || categories.includes('error') || categories.includes('default')) {
        const seconds = Number.parseFloat(rawSeconds ?? '')
        if (Number.isFinite(seconds) && seconds > maxSeconds) maxSeconds = seconds
      }
    }
    if (maxSeconds > 0) return Math.ceil(maxSeconds * 1000)
  }

  const retryAfter = headers.get('retry-after')
  if (retryAfter) {
    const seconds = Number.parseFloat(retryAfter)
    if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds * 1000)
    const retryDate = Date.parse(retryAfter)
    if (Number.isFinite(retryDate) && retryDate > Date.now()) return retryDate - Date.now()
  }

  return 60_000
}

export function createEnvelopeTransport(
  dsn: ParsedDsn,
  options: EnvelopeTransportOptions = {},
): EnvelopeTransport {
  const maxInFlight = options.maxInFlight ?? 5
  const maxEventsPerWindow = options.maxEventsPerWindow ?? 30
  const windowMs = options.windowMs ?? 60_000

  let closed = false
  let rateLimitedUntil = 0
  const recentTimestamps: number[] = []
  const inFlight = new Set<Promise<boolean>>()

  function allowSend(now: number): boolean {
    if (closed) return false
    if (now < rateLimitedUntil) return false
    if (inFlight.size >= maxInFlight) return false

    while (recentTimestamps.length > 0 && now - recentTimestamps[0]! >= windowMs) {
      recentTimestamps.shift()
    }
    if (recentTimestamps.length >= maxEventsPerWindow) return false
    recentTimestamps.push(now)
    return true
  }

  function send(event: SentryEvent): Promise<boolean> {
    const now = Date.now()
    if (!allowSend(now)) return Promise.resolve(false)

    const body = buildEventEnvelope(event, dsn)
    const fetchFn = options.fetchImpl ?? globalThis.fetch
    if (typeof fetchFn !== 'function') return Promise.resolve(false)

    const request = (async (): Promise<boolean> => {
      try {
        const response = await fetchFn(dsn.envelopeUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-sentry-envelope',
            'X-Sentry-Auth': dsn.authHeader,
          },
          body,
        })
        if (response.status === 429) {
          rateLimitedUntil = Date.now() + parseRetryDelayMs(response.headers)
          return false
        }
        return response.ok
      } catch {
        // Never allow crash reporting network failures to throw or trigger recursive reports.
        return false
      }
    })()

    inFlight.add(request)
    void request.finally(() => {
      inFlight.delete(request)
    })
    return request
  }

  async function flush(timeoutMs = 2000): Promise<boolean> {
    if (inFlight.size === 0) return true
    const all = Promise.allSettled([...inFlight]).then(() => true)
    if (timeoutMs <= 0) return all
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<boolean>(resolve => {
      timer = setTimeout(() => resolve(false), timeoutMs)
    })
    const result = await Promise.race([all, timeout])
    if (timer !== undefined) clearTimeout(timer)
    return result
  }

  async function close(timeoutMs = 2000): Promise<boolean> {
    closed = true
    return flush(timeoutMs)
  }

  return { send, flush, close }
}
