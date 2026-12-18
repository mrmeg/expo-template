import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { ComponentsPage } from '~/features/gallery/ComponentsPage'

export const Route = createFileRoute('/components/')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.gallery.title', 'web.gallery.description'),
  component: ComponentsPage,
})
