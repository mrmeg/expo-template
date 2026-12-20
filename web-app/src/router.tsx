/**
 * The router, made once per request on the server and once per page load in
 * the browser. Everything a render needs that must not be shared between
 * visitors is made here and handed down through the router's context: the
 * query cache, the translations in the visitor's language, and the request
 * hints (`src/app/hints.ts`).
 */
import type { QueryClient } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import type { i18n as I18n } from 'i18next'

import { createQueryClient } from '@/client/lib/queryClient'

import { readRequestHints, type RequestHints } from '@mrmeg/web-ui/ssr'
import { createI18n } from './app/i18n'
import { routeTree } from './routeTree.gen'

export interface RouterContext {
  queryClient: QueryClient
  i18n: I18n
  hints: RequestHints
}

export function getRouter() {
  const hints = readRequestHints()
  const context: RouterContext = {
    queryClient: createQueryClient(),
    i18n: createI18n(hints.language),
    hints,
  }

  const router = createRouter({
    routeTree,
    context,
    // A link's page loads when the pointer reaches it, so the click paints at once.
    defaultPreload: 'intent',
    // The query cache decides what is stale, not the router.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
  })

  // What a loader fetched on the server streams to the browser's cache, and the provider wraps the tree.
  setupRouterSsrQueryIntegration({ router, queryClient: context.queryClient })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
