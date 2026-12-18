/**
 * Server alpha's data: the template's server catalog
 * (`server/api/template/examples.ts`), the same function the Expo build's
 * loader (`client/features/server-alpha/loader.ts`) and
 * `/api/template/examples` call.
 *
 * For a server render it runs in-process with the page request, so the first
 * HTML carries the catalog and the request it describes is the page's own.
 * In the browser (a navigation from another page) there is nothing to run
 * in-process: the loader fetches the API route that exposes the same catalog,
 * which is what the Expo build's loader endpoint does on a client navigation.
 *
 * Both routes use it, the one with a param too: this server renders every
 * request, so `/server-alpha/<example>` needs no client fetch of its own.
 */
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest, setResponseHeader, setResponseStatus } from '@tanstack/react-start/server'

import { CATALOG_ENDPOINT, failureMessage, fetchJson, type TemplateServerCatalog } from './api'

/** How this render got its catalog. */
export type CatalogSource = 'in-process' | 'api'

export type ServerAlphaLoaderData =
  | { ok: true; catalog: TemplateServerCatalog; source: CatalogSource }
  | { ok: false; message: string }

/** The catalog. With `example`, a server render of an id the catalog lacks answers 404. */
export const loadServerAlphaCatalog = createIsomorphicFn()
  .server(async (example?: string): Promise<ServerAlphaLoaderData> => {
    // Per request, and never stored: the status describes the request that asked.
    setResponseHeader('Cache-Control', 'no-store')
    const { getTemplateServerCatalog } = await import('@/server/api/template/examples')
    const catalog = getTemplateServerCatalog(getRequest())
    if (example !== undefined && !catalog.examples.some(entry => entry.id === example)) setResponseStatus(404)
    return { ok: true, catalog, source: 'in-process' }
  })
  .client(async (_example?: string): Promise<ServerAlphaLoaderData> => {
    try {
      return { ok: true, catalog: await fetchJson<TemplateServerCatalog>(CATALOG_ENDPOINT), source: 'api' }
    } catch (error) {
      return { ok: false, message: failureMessage(error) }
    }
  })
