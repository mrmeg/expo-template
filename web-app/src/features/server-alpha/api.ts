/**
 * The template's API routes the server alpha pages call from the browser.
 * They answer on this server as on the Expo build's: `src/routes/api/template/`
 * forwards to the Expo app's `app/api/template/*+api.ts`.
 */
import type { TemplateServerCatalog } from '@/server/api/template/examples'
import type { TemplateServerStatus } from '@/server/api/template/status'

export const STATUS_ENDPOINT = '/api/template/status'
export const CATALOG_ENDPOINT = '/api/template/examples'
export const ECHO_ENDPOINT = '/api/template/echo'

export type { TemplateServerCatalog, TemplateServerStatus }

/** What `/api/template/echo` answers (`app/api/template/echo+api.ts`). */
export interface TemplateEchoResponse {
  body: unknown
  echoedAt: string
  status: TemplateServerStatus
}

/** Fetches JSON, treating a non-2xx answer as a failure like a network error. */
export async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init)
  if (!response.ok) throw new Error(`${input} responded ${response.status}`)
  return (await response.json()) as T
}

export function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
