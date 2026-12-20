import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { MediaLabPage } from '~/features/media-lab/MediaLabPage'

export const Route = createFileRoute('/media-lab')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.media-lab.title', 'web.media-lab.seoDescription'),
  component: MediaLabPage,
})
