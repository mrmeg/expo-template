import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { BlocksGalleryPage } from '~/features/blocks/BlocksGalleryPage'

export const Route = createFileRoute('/blocks/')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.blocks.title', 'web.blocks.seoDescription'),
  component: BlocksGalleryPage,
})
