/** `/api/media/<action>`: list, upload URL, signed URLs, delete. The Expo app's route module answers. */
import { createFileRoute } from '@tanstack/react-router'

import * as route from '@/app/api/media/[action]+api'

export const Route = createFileRoute('/api/media/$action')({
  server: {
    handlers: {
      OPTIONS: ({ request, params }) => route.OPTIONS(request, params),
      GET: ({ request, params }) => route.GET(request, params),
      POST: ({ request, params }) => route.POST(request, params),
      DELETE: ({ request, params }) => route.DELETE(request, params),
    },
  },
})
