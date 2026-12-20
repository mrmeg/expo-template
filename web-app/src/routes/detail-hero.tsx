import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { DetailHeroPage } from '~/features/templates/DetailHeroPage'

export const Route = createFileRoute('/detail-hero')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.detailHero.title', 'web.templates.routes.detailHero.description'),
  component: DetailHeroPage,
})
