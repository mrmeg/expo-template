/** `/api/template/examples`. The Expo app's route module answers. */
import { createFileRoute } from '@tanstack/react-router'

import * as route from '@/app/api/template/examples+api'

export const Route = createFileRoute('/api/template/examples')({
  server: {
    handlers: {
      OPTIONS: ({ request }) => route.OPTIONS(request),
      GET: ({ request }) => route.GET(request),
    },
  },
})
