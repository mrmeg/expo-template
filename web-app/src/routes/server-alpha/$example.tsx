import { createFileRoute } from '@tanstack/react-router'

import { loadServerAlphaCatalog } from '~/features/server-alpha/loader'
import { serverAlphaExampleHead, ServerAlphaExamplePage } from '~/features/server-alpha/ServerAlphaExamplePage'
import { ServerAlphaPending } from '~/features/server-alpha/ServerAlphaPage'

export const Route = createFileRoute('/server-alpha/$example')({
  loader: ({ params }) => loadServerAlphaCatalog(params.example),
  head: ({ match, loaderData, params }) => serverAlphaExampleHead(match.context.i18n, loaderData, params.example),
  pendingComponent: ServerAlphaPending,
  component: ServerAlphaExampleRoute,
})

function ServerAlphaExampleRoute() {
  const { example } = Route.useParams()
  return <ServerAlphaExamplePage loaded={Route.useLoaderData()} example={example} />
}
