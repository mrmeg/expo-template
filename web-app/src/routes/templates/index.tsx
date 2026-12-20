import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { TemplatesPage } from '~/features/templates/TemplatesPage'

export const Route = createFileRoute('/templates/')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.gallery.title', 'web.templates.gallery.seoDescription'),
  component: TemplatesPage,
})
