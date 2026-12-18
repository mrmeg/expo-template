import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { loadServerAlphaCatalog } from '~/features/server-alpha/loader'
import { ServerAlphaPage, ServerAlphaPending } from '~/features/server-alpha/ServerAlphaPage'

export const Route = createFileRoute('/server-alpha/')({
  loader: () => loadServerAlphaCatalog(),
  head: ({ match }) => pageHead(match.context.i18n, 'web.server-alpha.title', 'web.server-alpha.seoDescription'),
  pendingComponent: ServerAlphaPending,
  component: ServerAlphaRoute,
})

function ServerAlphaRoute() {
  return <ServerAlphaPage loaded={Route.useLoaderData()} />
}
