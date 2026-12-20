import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { DashboardPage } from '~/features/templates/DashboardPage'

export const Route = createFileRoute('/screen-dashboard')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.dashboard.title', 'web.templates.routes.dashboard.description'),
  component: DashboardPage,
})
