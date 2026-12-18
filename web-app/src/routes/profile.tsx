import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { ProfilePage } from '~/features/profile/ProfilePage'

export const Route = createFileRoute('/profile')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.nav.profile'),
  component: ProfilePage,
})
