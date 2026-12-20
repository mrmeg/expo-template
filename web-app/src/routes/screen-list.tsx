import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { ListPage } from '~/features/templates/ListPage'

export const Route = createFileRoute('/screen-list')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.list.title', 'web.templates.routes.list.description'),
  component: ListPage,
})
