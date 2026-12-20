import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { AuthDemoPage } from '~/features/auth/AuthDemoPage'

export const Route = createFileRoute('/auth-demo')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.auth.demo.title', 'web.auth.demo.seoDescription'),
  component: AuthDemoPage,
})
