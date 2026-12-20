import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { ErrorPage } from '~/features/templates/ErrorPage'

export const Route = createFileRoute('/screen-error')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.error.title', 'web.templates.routes.error.description'),
  component: ErrorPage,
})
