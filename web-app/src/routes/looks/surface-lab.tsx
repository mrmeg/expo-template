import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { SurfaceLabPage } from '~/features/looks/SurfaceLabPage'

export const Route = createFileRoute('/looks/surface-lab')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.looks.surfaceLabTitle', 'web.looks.surfaceLabDescription'),
  component: SurfaceLabPage,
})
