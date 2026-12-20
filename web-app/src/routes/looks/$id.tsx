import { createFileRoute } from '@tanstack/react-router'

import { getAppName } from '@/client/lib/identity'
import { getDemoLook } from '@/client/showcase/lookReference'

import { LookDetailPage } from '~/features/looks/LookDetailPage'

export const Route = createFileRoute('/looks/$id')({
  head: ({ params }) => {
    const demo = getDemoLook(params.id)
    const title = demo ? `${demo.look.name} look · ${getAppName()}` : `Look · ${getAppName()}`
    const description = demo?.look.description
    return {
      meta: [
        { title },
        ...(description ? [{ name: 'description', content: description }] : []),
      ],
    }
  },
  component: LookDetailRoute,
})

function LookDetailRoute() {
  const { id } = Route.useParams()
  return <LookDetailPage id={id} />
}
