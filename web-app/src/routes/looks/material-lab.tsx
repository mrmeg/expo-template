import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { MaterialLabPage } from '~/features/looks/MaterialLabPage'

export const Route = createFileRoute('/looks/material-lab')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.looks.materialLabTitle', 'web.looks.materialLabDescription'),
  component: MaterialLabPage,
})
