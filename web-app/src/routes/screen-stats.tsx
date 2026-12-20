import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { StatsPage } from '~/features/templates/StatsPage'

export const Route = createFileRoute('/screen-stats')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.stats.title', 'web.templates.routes.stats.description'),
  component: StatsPage,
})
