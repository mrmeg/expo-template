import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { ChatPage } from '~/features/templates/ChatPage'

export const Route = createFileRoute('/screen-chat')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.chat.title', 'web.templates.routes.chat.description'),
  component: ChatPage,
})
