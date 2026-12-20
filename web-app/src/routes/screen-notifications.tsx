import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { NotificationsPage } from '~/features/templates/NotificationsPage'

export const Route = createFileRoute('/screen-notifications')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.notifications.title', 'web.templates.routes.notifications.description'),
  component: NotificationsPage,
})
