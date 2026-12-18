import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { SettingsPage } from '~/features/settings/SettingsPage'

export const Route = createFileRoute('/settings')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.nav.settings', 'web.settings.seoDescription'),
  component: SettingsPage,
})
