import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { DeveloperPage } from '~/features/developer/DeveloperPage'

export const Route = createFileRoute('/developer')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.developer.title', 'web.developer.seoDescription'),
  component: DeveloperPage,
})
