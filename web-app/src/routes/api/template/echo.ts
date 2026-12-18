/** `/api/template/echo`. The Expo app's route module answers. */
import { createFileRoute } from '@tanstack/react-router'

import * as route from '@/app/api/template/echo+api'

export const Route = createFileRoute('/api/template/echo')({
  server: {
    handlers: {
      OPTIONS: ({ request }) => route.OPTIONS(request),
      POST: ({ request }) => route.POST(request),
    },
  },
})
