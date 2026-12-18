import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { loadMediaStorageStatus } from '~/features/media/loader'
import { MediaPage, MediaPagePending } from '~/features/media/MediaPage'

export const Route = createFileRoute('/media')({
  loader: () => loadMediaStorageStatus(),
  head: ({ match }) => pageHead(match.context.i18n, 'web.nav.media', 'web.media.seoDescription'),
  pendingComponent: MediaPagePending,
  component: MediaRoute,
})

function MediaRoute() {
  return <MediaPage loaded={Route.useLoaderData()} />
}
