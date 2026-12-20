import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { LooksPage } from '~/features/looks/LooksPage'

export const Route = createFileRoute('/looks/')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.looks.title', 'web.looks.description'),
  component: LooksPage,
})
