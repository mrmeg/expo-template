import { createFileRoute, notFound } from '@tanstack/react-router'

import { getAppName } from '@/client/lib/identity'

import { ComponentPage } from '~/features/gallery/ComponentPage'
import { findComponent } from '~/features/gallery/components'

export const Route = createFileRoute('/components/$id')({
  // An address that names no component is a 404, on the server too.
  beforeLoad: ({ params }) => {
    if (findComponent(params.id) === undefined) throw notFound()
  },
  head: ({ params }) => {
    const component = findComponent(params.id)
    return { meta: [{ title: `${component?.name ?? params.id} · ${getAppName()}` }] }
  },
  component: ComponentRoute,
})

function ComponentRoute() {
  const { id } = Route.useParams()
  const component = findComponent(id)
  // `beforeLoad` already refused an unknown id.
  return component === undefined ? null : <ComponentPage component={component} />
}
