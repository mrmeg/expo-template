import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { SettingsPage } from '~/features/templates/SettingsPage'

export const Route = createFileRoute('/screen-settings')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.settings.title', 'web.templates.routes.settings.description'),
  component: SettingsPage,
})
