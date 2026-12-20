/**
 * `expo-server`, as far as shared code reads it.
 *
 * `shared/ssr*.ts` read the page request's cookies through Expo Server's
 * ambient request scope (`requestHeaders()`), and fall back when there is none.
 * On this server the scope is TanStack Start's, so the same readers work
 * unchanged during a server render. In the browser there is no request:
 * `requestHeaders()` throws, as Expo's does, and each reader takes its fallback.
 */
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeaders, setResponseHeader } from '@tanstack/react-start/server'

export type ImmutableRequest = Request

function noRequest(): never {
  throw new Error('No request scope: this runs in the browser, or outside a request.')
}

/** The page request's headers during a server render. Throws anywhere else. */
export const requestHeaders = createIsomorphicFn()
  .server((): Headers => getRequestHeaders() as unknown as Headers)
  .client((): Headers => noRequest())

type HeaderChanges = Record<string, string> | ((headers: Headers) => void)

/** Sets headers on the response being built. Throws outside a request, as Expo's does. */
export const setResponseHeaders = createIsomorphicFn()
  .server((changes: HeaderChanges): void => {
    const headers = new Headers()
    if (typeof changes === 'function') changes(headers)
    else for (const [name, value] of Object.entries(changes)) headers.set(name, value)
    headers.forEach((value, name) => setResponseHeader(name as never, value))
  })
  .client((_changes: HeaderChanges): void => noRequest())

/** Expo's deployment environment name. This server has none. */
export function environment(): string | null {
  return null
}

/** Expo's configured origin. This server has none: requests are same-origin. */
export function origin(): string | null {
  return null
}

/**
 * Expo Server's `StatusError`: thrown from an API route, it becomes a response
 * with its status and a JSON body (`{ "error": message }` unless a body is
 * given). Same constructor and fields as `expo-server`'s `runtime/error.js`,
 * so a route module behaves the same on both servers. `errorToResponse` is how
 * a forwarding route turns what a handler threw into that response.
 */
export class StatusError extends Error {
  status: number
  body: string

  constructor(status = 500, body?: { error?: string; [key: string]: unknown } | Error | string, errorOptions?: { cause?: unknown }) {
    const bodyCause = body != null && typeof body === 'object' && !(body instanceof Error) ? body.cause : undefined
    const cause = errorOptions?.cause ?? bodyCause
    let message = typeof body === 'object' ? (body instanceof Error ? body.message : body.error) : body
    if (message == null) {
      message = ({ 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 500: 'Internal Server Error' } as Record<number, string>)[status] ?? 'Unknown Error'
    }
    super(message, cause !== undefined ? { cause } : undefined)
    this.name = 'StatusError'
    this.status = status
    if (body instanceof Error) this.body = JSON.stringify({ error: body.message }, null, 2)
    else this.body = typeof body === 'object' ? JSON.stringify(body, null, 2) : (body ?? JSON.stringify({ error: message }, null, 2))
  }
}

/** The response Expo Server sends for an error a route threw. */
export function errorToResponse(error: unknown): Response {
  if (error instanceof StatusError) {
    return new Response(error.body, { status: error.status, headers: { 'Content-Type': 'application/json; charset=utf-8' } })
  }
  if (error !== null && typeof error === 'object' && 'status' in error && typeof error.status === 'number') {
    const body = 'body' in error && typeof error.body === 'string'
      ? error.body
      : JSON.stringify({ error: (error as { message?: string }).message }, null, 2)
    return new Response(body, { status: error.status })
  }
  return new Response(`${error}`, { status: 500 })
}
