import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { FaqPage } from '~/features/templates/FaqPage'

export const Route = createFileRoute('/screen-faq')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.faq.title', 'web.templates.routes.faq.description'),
  component: FaqPage,
})
