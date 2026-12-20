/**
 * Tests for the Sentry HTTP Envelope client (`shims/@sentry/envelope.ts` and
 * `shims/@sentry/react-native.ts`).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import {
  buildEventEnvelope,
  parseDsn,
  parseStackTrace,
  SDK_NAME,
  SDK_VERSION,
  utf8ByteLength,
} from '../src/shims/@sentry/envelope'
import * as Sentry from '../src/shims/@sentry/react-native'
import { hostMock } from './hostMock'

interface CapturedRequest {
  url: string
  method: string
  headers: Record<string, string>
  body: string
}

const VALID_DSN = 'https://abc123def456@o42.ingest.us.sentry.io/987654'
let requests: CapturedRequest[] = []
let fetchResponder: (url: string, init?: RequestInit) => Promise<Response>

const originalFetch = globalThis.fetch

function parseEnvelope(raw: string): {
  envelopeHeader: Record<string, unknown>
  itemHeader: Record<string, unknown>
  payload: Record<string, unknown>
  payloadRaw: string
} {
  const lines = raw.split('\n')
  expect(lines.length).toBe(3)
  return {
    envelopeHeader: JSON.parse(lines[0]!) as Record<string, unknown>,
    itemHeader: JSON.parse(lines[1]!) as Record<string, unknown>,
    payload: JSON.parse(lines[2]!) as Record<string, unknown>,
    payloadRaw: lines[2]!,
  }
}

beforeAll(() => {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const headers: Record<string, string> = {}
    if (init?.headers && typeof init.headers === 'object' && !Array.isArray(init.headers)) {
      for (const [k, v] of Object.entries(init.headers as Record<string, string>)) headers[k] = v
    }
    requests.push({
      url,
      method: init?.method ?? 'GET',
      headers,
      body: typeof init?.body === 'string' ? init.body : '',
    })
    return fetchResponder(url, init)
  }) as unknown as typeof fetch
})

afterAll(() => {
  globalThis.fetch = originalFetch
})

beforeEach(async () => {
  requests = []
  fetchResponder = async () => new Response(JSON.stringify({ id: 'ok' }), { status: 200 })
  await Sentry.close()
  Sentry.getCurrentScope().clear()
})

afterEach(async () => {
  Sentry.setNativeCrashProvider(undefined)
  await Sentry.close()
  Sentry.getCurrentScope().clear()
})

describe('DSN parsing', () => {
  test('parses standard Sentry DSN into envelope endpoint and X-Sentry-Auth header', () => {
    const parsed = parseDsn(VALID_DSN)
    expect(parsed).not.toBeNull()
    expect(parsed!.envelopeUrl).toBe('https://o42.ingest.us.sentry.io/api/987654/envelope/')
    expect(parsed!.publicKey).toBe('abc123def456')
    expect(parsed!.projectId).toBe('987654')
    expect(parsed!.authHeader).toBe(
      `Sentry sentry_version=7, sentry_client=${SDK_NAME}/${SDK_VERSION}, sentry_key=abc123def456`,
    )
  })

  test('supports custom port, path prefix, and rejects invalid or blank DSNs', () => {
    const selfHosted = parseDsn('http://pub@sentry.internal:9000/sub/path/123')
    expect(selfHosted?.envelopeUrl).toBe('http://sentry.internal:9000/sub/path/api/123/envelope/')

    expect(parseDsn('')).toBeNull()
    expect(parseDsn('   ')).toBeNull()
    expect(parseDsn('not-a-dsn')).toBeNull()
    expect(parseDsn('https://key@sentry.io/not-numeric')).toBeNull()
    expect(parseDsn('ftp://key@sentry.io/123')).toBeNull()
  })
})

describe('Stack trace parsing and envelope formatting', () => {
  test('parses Hermes, V8, and JSC stack frames ordered oldest-to-newest', () => {
    const hermesStack = [
      'TypeError: Cannot read property of undefined',
      '    at crashHere (address at main.hbc:1:48210)',
      '    at onPress (main.hbc:1:12033)',
      '    at node_modules/react/index.js:12:4',
    ].join('\n')

    const hermesFrames = parseStackTrace(hermesStack)
    expect(hermesFrames).toEqual([
      { filename: 'node_modules/react/index.js', function: '<anonymous>', lineno: 12, colno: 4, in_app: false },
      { filename: 'main.hbc', function: 'onPress', lineno: 1, colno: 12033, in_app: true },
      { filename: 'main.hbc', function: 'crashHere', lineno: 1, colno: 48210, in_app: true },
    ])

    const v8Stack = [
      'Error: boom',
      '    at innerFn (/app/src/Home.tsx:42:13)',
      '    at async outerFn (file:///app/src/App.tsx:10:5)',
    ].join('\n')
    const v8Frames = parseStackTrace(v8Stack)
    expect(v8Frames[0]).toMatchObject({ function: 'outerFn', filename: 'file:///app/src/App.tsx', lineno: 10, colno: 5 })
    expect(v8Frames[1]).toMatchObject({ function: 'innerFn', filename: '/app/src/Home.tsx', lineno: 42, colno: 13 })

    const jscStack = 'render@file:///app/index.js:88:12\n@[native code]'
    const jscFrames = parseStackTrace(jscStack)
    expect(jscFrames).toEqual([
      { filename: '[native code]', function: '<anonymous>', in_app: false },
      { filename: 'file:///app/index.js', function: 'render', lineno: 88, colno: 12, in_app: true },
    ])
  })

  test('buildEventEnvelope formats valid newline-delimited JSON with exact UTF-8 byte length', () => {
    const dsn = parseDsn(VALID_DSN)!
    const raw = buildEventEnvelope(
      {
        event_id: '0123456789abcdef0123456789abcdef',
        timestamp: 1700000000,
        platform: 'javascript',
        message: 'Crash with unicode 🚀 café',
      },
      dsn,
    )

    const { envelopeHeader, itemHeader, payload, payloadRaw } = parseEnvelope(raw)
    expect(envelopeHeader.event_id).toBe('0123456789abcdef0123456789abcdef')
    expect(envelopeHeader.dsn).toBe(VALID_DSN)
    expect(itemHeader.type).toBe('event')
    expect(itemHeader.content_type).toBe('application/json')
    expect(itemHeader.length).toBe(Buffer.byteLength(payloadRaw, 'utf8'))
    expect(itemHeader.length).toBe(utf8ByteLength(payloadRaw))
    expect(payload.message).toBe('Crash with unicode 🚀 café')
  })
})

describe('Sentry SDK client behavior', () => {
  test('fails closed with zero network traffic when DSN is omitted or enabled=false', async () => {
    Sentry.init({ dsn: '' })
    expect(Sentry.captureException(new Error('ignored'))).toBe('')
    expect(Sentry.captureMessage('ignored')).toBe('')
    await Sentry.flush()
    expect(requests).toEqual([])

    Sentry.init({ dsn: VALID_DSN, enabled: false })
    expect(Sentry.captureException(new Error('disabled'))).toBe('')
    await Sentry.flush()
    expect(requests).toEqual([])
  })

  test('delivers captureException with scope user, tags, extra, contexts, and breadcrumbs', async () => {
    Sentry.init({
      dsn: VALID_DSN,
      release: 'com.mrmeg.template.nitro@1.2.0+4',
      dist: '4',
      environment: 'production',
      maxBreadcrumbs: 2,
    })

    Sentry.setUser({ id: 'u-1', email: 'matt@example.com' })
    Sentry.setTag('screen', 'Tasks')
    Sentry.setTags({ theme: 'dark', look: 'glass' })
    Sentry.setExtra('attempt', 3)
    Sentry.setExtras({ retries: 2 })
    Sentry.setContext('device', { model: 'Pixel 8' })
    Sentry.addBreadcrumb({ category: 'nav', message: 'first' })
    Sentry.addBreadcrumb({ category: 'nav', message: 'second' })
    Sentry.addBreadcrumb({ category: 'ui.click', message: 'third' })

    const err = new TypeError('Task failed')
    const eventId = Sentry.captureException(err, {
      contexts: { react: { componentStack: '\n  in TaskScreen' } },
    })

    expect(eventId).toMatch(/^[0-9a-f]{32}$/)
    await Sentry.flush()

    expect(requests.length).toBe(1)
    expect(requests[0]!.url).toBe('https://o42.ingest.us.sentry.io/api/987654/envelope/')
    expect(requests[0]!.headers['Content-Type']).toBe('application/x-sentry-envelope')
    expect(requests[0]!.headers['X-Sentry-Auth']).toContain('sentry_key=abc123def456')

    const { payload } = parseEnvelope(requests[0]!.body)
    expect(payload.event_id).toBe(eventId)
    expect(payload.release).toBe('com.mrmeg.template.nitro@1.2.0+4')
    expect(payload.dist).toBe('4')
    expect(payload.environment).toBe('production')
    expect(payload.user).toEqual({ id: 'u-1', email: 'matt@example.com' })
    expect(payload.tags).toEqual({ screen: 'Tasks', theme: 'dark', look: 'glass' })
    expect(payload.extra).toEqual({ attempt: 3, retries: 2 })
    expect(payload.contexts).toEqual({
      device: { model: 'Pixel 8' },
      react: { componentStack: '\n  in TaskScreen' },
    })
    // maxBreadcrumbs=2 keeps only the last two
    const crumbs = (payload.breadcrumbs as { values: Array<{ message: string }> }).values
    expect(crumbs.map(c => c.message)).toEqual(['second', 'third'])

    const exc = (payload.exception as { values: Array<{ type: string; value: string; stacktrace?: { frames: unknown[] } }> }).values[0]!
    expect(exc.type).toBe('TypeError')
    expect(exc.value).toBe('Task failed')
    expect(exc.stacktrace?.frames.length).toBeGreaterThan(0)
  })

  test('withScope isolates tags/level without leaking to root scope, and captureMessage works', async () => {
    Sentry.init({ dsn: VALID_DSN })
    Sentry.setTag('global', 'yes')

    Sentry.withScope(scope => {
      expect(Sentry.getCurrentScope()).toBe(scope)
      scope.setTag('local', 'scoped')
      scope.setLevel('warning')
      Sentry.captureMessage('low disk space', 'warning')
    })

    Sentry.captureMessage('after scope')
    await Sentry.flush()

    expect(requests.length).toBe(2)
    const first = parseEnvelope(requests[0]!.body).payload
    const second = parseEnvelope(requests[1]!.body).payload

    expect(first.message).toBe('low disk space')
    expect(first.level).toBe('warning')
    expect(first.tags).toEqual({ global: 'yes', local: 'scoped' })

    expect(second.message).toBe('after scope')
    expect(second.level).toBe('info')
    expect(second.tags).toEqual({ global: 'yes' })
  })

  test('respects 429 Retry-After rate limiting and swallows network failures safely', async () => {
    let call = 0
    fetchResponder = async () => {
      call++
      if (call === 1) {
        return new Response('rate limited', { status: 429, headers: { 'Retry-After': '60' } })
      }
      throw new TypeError('network down')
    }

    Sentry.init({ dsn: VALID_DSN })
    Sentry.captureMessage('first')
    await Sentry.flush()

    // Second event while rate-limited should be dropped without hitting fetch
    Sentry.captureMessage('dropped-during-backoff')
    await Sentry.flush()
    expect(requests.length).toBe(1)

    // Network failure on a fresh client must never throw
    await Sentry.close()
    requests = []
    fetchResponder = async () => {
      throw new TypeError('offline')
    }
    Sentry.init({ dsn: VALID_DSN })
    expect(() => Sentry.captureException(new Error('offline boom'))).not.toThrow()
    await expect(Sentry.flush()).resolves.toBe(true)
    expect(requests.length).toBe(1)
  })

  test('flushes pending native crash report when app-host exposes getPendingCrashReport', async () => {
    // Verify dynamic lookup across supported app-host export shapes
    expect(Sentry.findNativeCrashProvider({})).toBeNull()
    expect(Sentry.findNativeCrashProvider({ getPendingCrashReport: () => null })).not.toBeNull()
    expect(
      Sentry.findNativeCrashProvider({ CrashReporter: { getPendingCrashReport: () => null } }),
    ).not.toBeNull()
    expect(
      Sentry.findNativeCrashProvider({ host: { getPendingCrashReport: () => null } }),
    ).not.toBeNull()

    let cleared = false
    Sentry.setNativeCrashProvider({
      getPendingCrashReport: async () =>
        JSON.stringify({
          type: 'SIGSEGV',
          message: 'Native crash on previous launch',
          stack: '    at NativeCrash (main.hbc:1:999)',
          os: 'iOS 26.0',
        }),
      clearPendingCrashReport: async () => {
        cleared = true
      },
    })

    Sentry.init({ dsn: VALID_DSN, environment: 'production' })
    await Sentry.flush(1000)

    expect(requests.length).toBe(1)
    const { payload } = parseEnvelope(requests[0]!.body)
    expect(payload.level).toBe('fatal')
    expect((payload.tags as Record<string, string>)['crash.native']).toBe('true')
    expect((payload.contexts as Record<string, Record<string, unknown>>).native_crash?.os).toBe('iOS 26.0')
    const exc = (payload.exception as { values: Array<{ type: string; value: string }> }).values[0]!
    expect(exc.type).toBe('SIGSEGV')
    expect(exc.value).toBe('Native crash on previous launch')
    expect(cleared).toBe(true)
  })

  test('hooks ErrorUtils global handler and forwards to previous handler', async () => {
    const previousCalls: Array<[unknown, boolean | undefined]> = []
    let installedHandler: ((error: unknown, isFatal?: boolean) => void) | undefined = (err, fatal) => {
      previousCalls.push([err, fatal])
    }

    const g = globalThis as unknown as {
      ErrorUtils?: {
        getGlobalHandler: () => typeof installedHandler
        setGlobalHandler: (fn: typeof installedHandler) => void
      }
    }
    const prevErrorUtils = g.ErrorUtils
    g.ErrorUtils = {
      getGlobalHandler: () => installedHandler,
      setGlobalHandler: fn => {
        installedHandler = fn
      },
    }

    try {
      Sentry.init({ dsn: VALID_DSN })
      const boom = new Error('Uncaught fatal crash')
      installedHandler?.(boom, true)
      await Sentry.flush()

      expect(previousCalls).toEqual([[boom, true]])
      expect(requests.length).toBe(1)
      const { payload } = parseEnvelope(requests[0]!.body)
      expect(payload.level).toBe('fatal')
      const exc = (payload.exception as { values: Array<{ value: string; mechanism?: { handled: boolean } }> }).values[0]!
      expect(exc.value).toBe('Uncaught fatal crash')
      expect(exc.mechanism?.handled).toBe(false)
    } finally {
      g.ErrorUtils = prevErrorUtils
    }
  })

  test('wrap and integration helpers preserve compatibility', () => {
    const Comp = () => null
    expect(Sentry.wrap(Comp)).toBe(Comp)
    const nav = Sentry.reactNavigationIntegration()
    expect(() => nav.registerNavigationContainer({})).not.toThrow()
    expect(Sentry.mobileReplayIntegration()).toEqual({ name: 'MobileReplay' })
  })
})
