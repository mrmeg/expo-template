/** `/api/billing/<action>`: summary, checkout session, portal session. The Expo app's route module answers. */
import { createFileRoute } from '@tanstack/react-router'

import * as route from '@/app/api/billing/[action]+api'

export const Route = createFileRoute('/api/billing/$action')({
  server: {
    handlers: {
      OPTIONS: ({ request, params }) => route.OPTIONS(request, params),
      GET: ({ request, params }) => route.GET(request, params),
      POST: ({ request, params }) => route.POST(request, params),
    },
  },
})
