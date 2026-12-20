import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { ThemedShowcasePage } from '~/features/looks/ThemedShowcasePage'

export const Route = createFileRoute('/looks/themed-showcase')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.looks.themedShowcaseTitle', 'web.looks.themedShowcaseDescription'),
  component: ThemedShowcasePage,
})
