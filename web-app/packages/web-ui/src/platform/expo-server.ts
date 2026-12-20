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
