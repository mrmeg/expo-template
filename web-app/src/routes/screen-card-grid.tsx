import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { CardGridPage } from '~/features/templates/CardGridPage'

export const Route = createFileRoute('/screen-card-grid')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.cardGrid.title', 'web.templates.routes.cardGrid.description'),
  component: CardGridPage,
})
