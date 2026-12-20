import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { ProfilePage } from '~/features/templates/ProfilePage'

export const Route = createFileRoute('/screen-profile')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.profile.title', 'web.templates.routes.profile.description'),
  component: ProfilePage,
})
