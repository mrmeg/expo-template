/**
 * `@sentry/react-native` implementation on top of Sentry's HTTP Envelope API (`./envelope.ts`).
 *
 * When `init({ dsn })` is given a valid DSN, captures JS exceptions, messages,
 * unhandled errors, and pending native crash reports from `app-host` (when available)
 * and delivers them directly via `fetch`. When `dsn` is blank or invalid (or
 * `enabled: false`), fails closed as a zero-network no-op.
 */
import type { ComponentType } from 'react'
import {
  createEnvelopeTransport,
  generateEventId,
  normalizeException,
  parseDsn,
  parseStackTrace,
  SDK_NAME,
  SDK_VERSION,
  type EnvelopeTransport,
  type SentryBreadcrumb,
  type SentryEvent,
  type SentrySeverityLevel,
  type SentryUser,
} from './envelope'

export type {
  ParsedDsn,
  SentryBreadcrumb,
  SentryEvent,
  SentryExceptionValue,
  SentrySeverityLevel,
  SentryStackFrame,
  SentryUser,
} from './envelope'

export interface SentryInitOptions {
  dsn?: string
  enabled?: boolean
  debug?: boolean
  release?: string
  dist?: string
  environment?: string
  sampleRate?: number
  tracesSampleRate?: number
  maxBreadcrumbs?: number
  attachStacktrace?: boolean
  integrations?: unknown[]
  beforeSend?: (event: SentryEvent, hint?: Record<string, unknown>) => SentryEvent | null
}

export interface CaptureContextObject {
  user?: SentryUser | null
  level?: SentrySeverityLevel
  tags?: Record<string, string>
  extra?: Record<string, unknown>
  contexts?: Record<string, Record<string, unknown>>
  fingerprint?: string[]
}

export type CaptureContext =
  | CaptureContextObject
  | Scope
  | ((scope: Scope) => Scope)

// --- Scope ---------------------------------------------------------------------------------------

const DEFAULT_MAX_BREADCRUMBS = 100

export class Scope {
  private _user: SentryUser | null = null
  private _tags: Record<string, string> = {}
  private _extra: Record<string, unknown> = {}
  private _contexts: Record<string, Record<string, unknown>> = {}
  private _level: SentrySeverityLevel | undefined = undefined
  private _fingerprint: string[] | undefined = undefined
  private _breadcrumbs: SentryBreadcrumb[] = []

  setUser(user: SentryUser | null): this {
    this._user = user === null ? null : { ...user }
    return this
  }

  setTag(key: string, value: string): this {
    this._tags[key] = String(value)
    return this
  }

  setTags(tags: Record<string, string>): this {
    for (const [key, value] of Object.entries(tags)) {
      this._tags[key] = String(value)
    }
    return this
  }

  setExtra(key: string, extra: unknown): this {
    this._extra[key] = extra
    return this
  }

  setExtras(extras: Record<string, unknown>): this {
    for (const [key, value] of Object.entries(extras)) {
      this._extra[key] = value
    }
    return this
  }

  setContext(name: string, context: Record<string, unknown> | null): this {
    if (context === null) {
      delete this._contexts[name]
    } else {
      this._contexts[name] = { ...context }
    }
    return this
  }

  setLevel(level: SentrySeverityLevel): this {
    this._level = level
    return this
  }

  setFingerprint(fingerprint: string[]): this {
    this._fingerprint = [...fingerprint]
    return this
  }

  addBreadcrumb(breadcrumb: SentryBreadcrumb, maxBreadcrumbs = DEFAULT_MAX_BREADCRUMBS): this {
    if (maxBreadcrumbs <= 0) return this
    const entry: SentryBreadcrumb = {
      timestamp: Date.now() / 1000,
      ...breadcrumb,
    }
    this._breadcrumbs.push(entry)
    while (this._breadcrumbs.length > maxBreadcrumbs) {
      this._breadcrumbs.shift()
    }
    return this
  }

  clearBreadcrumbs(): this {
    this._breadcrumbs = []
    return this
  }

  clear(): this {
    this._user = null
    this._tags = {}
    this._extra = {}
    this._contexts = {}
    this._level = undefined
    this._fingerprint = undefined
    this._breadcrumbs = []
    return this
  }

  clone(): Scope {
    const copy = new Scope()
    copy._user = this._user === null ? null : { ...this._user }
    copy._tags = { ...this._tags }
    copy._extra = { ...this._extra }
    for (const [name, ctx] of Object.entries(this._contexts)) {
      copy._contexts[name] = { ...ctx }
    }
    copy._level = this._level
    copy._fingerprint = this._fingerprint ? [...this._fingerprint] : undefined
    copy._breadcrumbs = this._breadcrumbs.map(crumb => ({ ...crumb }))
    return copy
  }

  applyToEvent(event: SentryEvent): SentryEvent {
    if (this._user !== null) {
      event.user = { ...this._user, ...(event.user ?? null) }
    }
    if (Object.keys(this._tags).length > 0) {
      event.tags = { ...this._tags, ...(event.tags ?? null) }
    }
    if (Object.keys(this._extra).length > 0) {
      event.extra = { ...this._extra, ...(event.extra ?? null) }
    }
    if (Object.keys(this._contexts).length > 0) {
      const merged: Record<string, Record<string, unknown>> = {}
      for (const [name, ctx] of Object.entries(this._contexts)) {
        merged[name] = { ...ctx }
      }
      if (event.contexts) {
        for (const [name, ctx] of Object.entries(event.contexts)) {
          merged[name] = { ...(merged[name] ?? null), ...ctx }
        }
      }
      event.contexts = merged
    }
    if (this._level !== undefined && event.level === undefined) {
      event.level = this._level
    }
    if (this._fingerprint !== undefined && event.fingerprint === undefined) {
      event.fingerprint = [...this._fingerprint]
    }
    if (this._breadcrumbs.length > 0) {
      const existing = event.breadcrumbs?.values ?? []
      event.breadcrumbs = { values: [...this._breadcrumbs, ...existing] }
    }
    return event
  }
}

// --- Client state --------------------------------------------------------------------------------

interface ClientState {
  options: SentryInitOptions
  transport: EnvelopeTransport
  maxBreadcrumbs: number
}

let client: ClientState | null = null
const rootScope = new Scope()
const scopeStack: Scope[] = [rootScope]
const pendingTasks = new Set<Promise<unknown>>()

let errorUtilsHooked = false
let rejectionHooked = false
let capturingGlobal = false

function activeScope(): Scope {
  return scopeStack[scopeStack.length - 1] ?? rootScope
}

function applyCaptureContext(base: Scope, context?: CaptureContext): Scope {
  if (context === undefined) return base
  if (context instanceof Scope) return context
  const scoped = base.clone()
  if (typeof context === 'function') {
    return context(scoped) ?? scoped
  }
  if (context.user !== undefined) scoped.setUser(context.user)
  if (context.level !== undefined) scoped.setLevel(context.level)
  if (context.tags) scoped.setTags(context.tags)
  if (context.extra) scoped.setExtras(context.extra)
  if (context.contexts) {
    for (const [name, value] of Object.entries(context.contexts)) {
      scoped.setContext(name, value)
    }
  }
  if (context.fingerprint) scoped.setFingerprint(context.fingerprint)
  return scoped
}

function dispatchEvent(
  draft: Omit<SentryEvent, 'event_id' | 'timestamp' | 'platform' | 'sdk'>,
  scope: Scope,
  hint?: Record<string, unknown>,
): string {
  const active = client
  if (active === null) return ''

  const sampleRate = active.options.sampleRate
  if (typeof sampleRate === 'number' && sampleRate < 1 && Math.random() >= sampleRate) {
    return ''
  }

  const event: SentryEvent = {
    event_id: generateEventId(),
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    sdk: { name: SDK_NAME, version: SDK_VERSION },
    ...(active.options.release ? { release: active.options.release } : null),
    ...(active.options.dist ? { dist: active.options.dist } : null),
    ...(active.options.environment ? { environment: active.options.environment } : null),
    ...draft,
  }

  scope.applyToEvent(event)

  let finalEvent: SentryEvent | null = event
  if (typeof active.options.beforeSend === 'function') {
    try {
      finalEvent = active.options.beforeSend(event, hint)
    } catch {
      return ''
    }
  }
  if (finalEvent === null) return ''

  void active.transport.send(finalEvent)
  return finalEvent.event_id
}

// --- Global error hooks --------------------------------------------------------------------------

interface ErrorUtilsLike {
  getGlobalHandler?: () => ((error: unknown, isFatal?: boolean) => void) | undefined
  setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void
}

function installGlobalHandlers(): void {
  const g = globalThis as unknown as {
    ErrorUtils?: ErrorUtilsLike
    addEventListener?: (type: string, listener: (event: unknown) => void) => void
  }

  if (!errorUtilsHooked && g.ErrorUtils && typeof g.ErrorUtils.setGlobalHandler === 'function') {
    errorUtilsHooked = true
    const previous = g.ErrorUtils.getGlobalHandler?.()
    g.ErrorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
      if (!capturingGlobal && client !== null) {
        capturingGlobal = true
        try {
          dispatchEvent(
            {
              level: isFatal ? 'fatal' : 'error',
              exception: {
                values: [normalizeException(error, { type: 'onerror', handled: false })],
              },
            },
            activeScope(),
            { originalException: error },
          )
        } finally {
          capturingGlobal = false
        }
      }
      previous?.(error, isFatal)
    })
  }

  if (!rejectionHooked && typeof g.addEventListener === 'function') {
    rejectionHooked = true
    g.addEventListener('unhandledrejection', (event: unknown) => {
      if (capturingGlobal || client === null) return
      capturingGlobal = true
      try {
        const reason =
          event !== null && typeof event === 'object' && 'reason' in event
            ? (event as { reason: unknown }).reason
            : event
        dispatchEvent(
          {
            level: 'error',
            exception: {
              values: [normalizeException(reason, { type: 'onunhandledrejection', handled: false })],
            },
          },
          activeScope(),
          { originalException: reason },
        )
      } finally {
        capturingGlobal = false
      }
    })
  }
}

// --- Optional native crash report bridge (`app-host`) --------------------------------------------

export interface NativeCrashProvider {
  getPendingCrashReport: () => unknown
  clearPendingCrashReport?: () => unknown
}

let customNativeCrashProvider: NativeCrashProvider | undefined

/** Optional override (primarily for tests) when `app-host` is stubbed without crash methods. */
export function setNativeCrashProvider(provider?: NativeCrashProvider): void {
  customNativeCrashProvider = provider
}

export function findNativeCrashProvider(mod: Record<string, unknown>): NativeCrashProvider | null {
  if (typeof mod.getPendingCrashReport === 'function') {
    return {
      getPendingCrashReport: mod.getPendingCrashReport as () => unknown,
      clearPendingCrashReport:
        typeof mod.clearPendingCrashReport === 'function'
          ? (mod.clearPendingCrashReport as () => unknown)
          : undefined,
    }
  }
  const reporter = mod.CrashReporter as Record<string, unknown> | undefined
  if (reporter && typeof reporter.getPendingCrashReport === 'function') {
    return {
      getPendingCrashReport: () => (reporter.getPendingCrashReport as () => unknown)(),
      clearPendingCrashReport:
        typeof reporter.clearPendingCrashReport === 'function'
          ? () => (reporter.clearPendingCrashReport as () => unknown)()
          : undefined,
    }
  }
  const host = mod.host as Record<string, unknown> | undefined
  if (host && typeof host.getPendingCrashReport === 'function') {
    return {
      getPendingCrashReport: () => (host.getPendingCrashReport as () => unknown)(),
      clearPendingCrashReport:
        typeof host.clearPendingCrashReport === 'function'
          ? () => (host.clearPendingCrashReport as () => unknown)()
          : undefined,
    }
  }
  return null
}

function normalizeNativeCrashReport(raw: unknown): Omit<SentryEvent, 'event_id' | 'timestamp' | 'platform' | 'sdk'> | null {
  if (raw === null || raw === undefined) return null

  let parsed: Record<string, unknown> | null = null
  let rawText: string | undefined

  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (trimmed === '') return null
    rawText = trimmed
    if (trimmed.startsWith('{')) {
      try {
        const candidate = JSON.parse(trimmed) as unknown
        if (candidate !== null && typeof candidate === 'object' && !Array.isArray(candidate)) {
          parsed = candidate as Record<string, unknown>
        }
      } catch {
        // Keep rawText as plain crash report.
      }
    }
  } else if (typeof raw === 'object' && !Array.isArray(raw)) {
    parsed = raw as Record<string, unknown>
  } else {
    return null
  }

  const type =
    (typeof parsed?.name === 'string' && parsed.name) ||
    (typeof parsed?.type === 'string' && parsed.type) ||
    (typeof parsed?.signal === 'string' && parsed.signal) ||
    'NativeCrash'
  const value =
    (typeof parsed?.message === 'string' && parsed.message) ||
    (typeof parsed?.reason === 'string' && parsed.reason) ||
    (rawText ? rawText.split('\n')[0]!.slice(0, 240) : 'Native crash detected on previous launch')
  const stackStr =
    (typeof parsed?.stack === 'string' && parsed.stack) ||
    (typeof parsed?.stackTrace === 'string' && parsed.stackTrace) ||
    rawText
  const frames = parseStackTrace(stackStr)

  const nativeContext: Record<string, unknown> = parsed ? { ...parsed } : { raw: rawText }
  if (rawText !== undefined && nativeContext.raw === undefined) {
    nativeContext.raw = rawText
  }

  return {
    level: 'fatal',
    tags: { 'crash.native': 'true' },
    contexts: { native_crash: nativeContext },
    exception: {
      values: [
        {
          type,
          value,
          ...(frames.length > 0 ? { stacktrace: { frames } } : null),
          mechanism: { type: 'native_crash', handled: false },
        },
      ],
    },
  }
}

function flushPendingNativeCrashReport(): void {
  const active = client
  if (active === null) return

  const task = (async () => {
    try {
      const provider =
        customNativeCrashProvider ??
        findNativeCrashProvider((await import('@mrmeg/nitro-host')) as Record<string, unknown>)
      if (provider === null) return
      const report = await provider.getPendingCrashReport()
      const draft = normalizeNativeCrashReport(report)
      if (draft === null || client !== active) return

      const event: SentryEvent = {
        event_id: generateEventId(),
        timestamp: Date.now() / 1000,
        platform: 'javascript',
        sdk: { name: SDK_NAME, version: SDK_VERSION },
        ...(active.options.release ? { release: active.options.release } : null),
        ...(active.options.dist ? { dist: active.options.dist } : null),
        ...(active.options.environment ? { environment: active.options.environment } : null),
        ...draft,
      }
      activeScope().applyToEvent(event)

      let finalEvent: SentryEvent | null = event
      if (typeof active.options.beforeSend === 'function') {
        finalEvent = active.options.beforeSend(event, { nativeCrash: true })
      }
      if (finalEvent === null) return

      const delivered = await active.transport.send(finalEvent)
      if (delivered) {
        await provider.clearPendingCrashReport?.()
      }
    } catch {
      // Optional bridge: missing module/method or native errors must never fail Sentry init.
    }
  })()

  pendingTasks.add(task)
  void task.finally(() => {
    pendingTasks.delete(task)
  })
}

// --- Public `@sentry/react-native` API -----------------------------------------------------------

export function init(options: SentryInitOptions = {}): void {
  if (options.enabled === false) {
    client = null
    return
  }
  const dsn = parseDsn(options.dsn)
  if (dsn === null) {
    client = null
    return
  }

  client = {
    options: { ...options },
    transport: createEnvelopeTransport(dsn),
    maxBreadcrumbs: options.maxBreadcrumbs ?? DEFAULT_MAX_BREADCRUMBS,
  }

  installGlobalHandlers()
  flushPendingNativeCrashReport()
}

export function captureException(error?: unknown, context?: CaptureContext): string {
  if (client === null) return ''
  const scope = applyCaptureContext(activeScope(), context)
  return dispatchEvent(
    {
      level: 'error',
      exception: {
        values: [normalizeException(error, { type: 'generic', handled: true })],
      },
    },
    scope,
    { originalException: error },
  )
}

export function captureMessage(
  message: string,
  levelOrContext?: SentrySeverityLevel | CaptureContext,
): string {
  if (client === null) return ''
  const isLevel = typeof levelOrContext === 'string'
  const level: SentrySeverityLevel = isLevel ? levelOrContext : 'info'
  const scope = isLevel ? activeScope() : applyCaptureContext(activeScope(), levelOrContext)
  return dispatchEvent(
    {
      level,
      message: String(message),
    },
    scope,
  )
}

export function setUser(user: SentryUser | null): void {
  activeScope().setUser(user)
}

export function setTag(key: string, value: string): void {
  activeScope().setTag(key, value)
}

export function setTags(tags: Record<string, string>): void {
  activeScope().setTags(tags)
}

export function setExtra(key: string, extra: unknown): void {
  activeScope().setExtra(key, extra)
}

export function setExtras(extras: Record<string, unknown>): void {
  activeScope().setExtras(extras)
}

export function setContext(name: string, context: Record<string, unknown> | null): void {
  activeScope().setContext(name, context)
}

export function addBreadcrumb(breadcrumb: SentryBreadcrumb): void {
  activeScope().addBreadcrumb(breadcrumb, client?.maxBreadcrumbs ?? DEFAULT_MAX_BREADCRUMBS)
}

export function getCurrentScope(): Scope {
  return activeScope()
}

export function withScope<T>(callback: (scope: Scope) => T): T {
  const child = activeScope().clone()
  scopeStack.push(child)
  try {
    return callback(child)
  } finally {
    scopeStack.pop()
  }
}

export function wrap<P>(component: ComponentType<P>): ComponentType<P> {
  return component
}

export function reactNavigationIntegration(): {
  name: string
  registerNavigationContainer: (_navigationContainerRef?: unknown) => void
} {
  return {
    name: 'ReactNavigation',
    registerNavigationContainer() {},
  }
}

export function mobileReplayIntegration(): { name: string } {
  return { name: 'MobileReplay' }
}

export async function flush(timeout?: number): Promise<boolean> {
  const active = client
  const tasks = [...pendingTasks]
  const work = async (): Promise<boolean> => {
    if (tasks.length > 0) await Promise.allSettled(tasks)
    if (active === null) return true
    return active.transport.flush(timeout)
  }
  if (timeout === undefined || timeout <= 0) return work()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timed = new Promise<boolean>(resolve => {
    timer = setTimeout(() => resolve(false), timeout)
  })
  const result = await Promise.race([work(), timed])
  if (timer !== undefined) clearTimeout(timer)
  return result
}

export async function close(timeout?: number): Promise<boolean> {
  const active = client
  client = null
  if (pendingTasks.size > 0) await Promise.allSettled([...pendingTasks])
  if (active === null) return true
  return active.transport.close(timeout)
}
