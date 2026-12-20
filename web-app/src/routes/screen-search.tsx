import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { SearchPage } from '~/features/templates/SearchPage'

export const Route = createFileRoute('/screen-search')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.search.title', 'web.templates.routes.search.description'),
  component: SearchPage,
})
