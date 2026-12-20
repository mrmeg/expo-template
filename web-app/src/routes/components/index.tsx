import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { ComponentsPage, validateComponentsSearch } from '~/features/gallery/ComponentsPage'

export const Route = createFileRoute('/components/')({
  validateSearch: validateComponentsSearch,
  head: ({ match }) => pageHead(match.context.i18n, 'web.gallery.title', 'web.gallery.description'),
  component: ComponentsRoute,
})

function ComponentsRoute() {
  const { category } = Route.useSearch()
  return <ComponentsPage initialCategory={category} />
}
