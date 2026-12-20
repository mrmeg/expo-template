import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { HeroPage } from '~/features/templates/HeroPage'

export const Route = createFileRoute('/screen-hero')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.hero.title', 'web.templates.routes.hero.description'),
  component: HeroPage,
})
