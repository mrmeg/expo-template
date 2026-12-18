import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { validateExploreSearch } from '~/features/explore/explore'
import { ExplorePage } from '~/features/explore/ExplorePage'

export const Route = createFileRoute('/')({
  validateSearch: validateExploreSearch,
  head: ({ match }) => pageHead(match.context.i18n, 'web.nav.explore', 'web.explore.seoDescription'),
  component: ExploreRoute,
})

function ExploreRoute() {
  const { q } = Route.useSearch()
  return <ExplorePage query={q ?? ''} />
}
