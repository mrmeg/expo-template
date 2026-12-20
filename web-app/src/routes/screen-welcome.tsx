import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { WelcomePage } from '~/features/templates/WelcomePage'

export const Route = createFileRoute('/screen-welcome')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.welcome.title', 'web.templates.routes.welcome.description'),
  component: WelcomePage,
})
