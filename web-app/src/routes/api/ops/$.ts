/**
 * `/api/ops/*`: the operations endpoint. The handler is the Expo app's own
 * route module, so both servers answer every operation the same way.
 */
import { createFileRoute } from '@tanstack/react-router'

import * as route from '@/app/api/ops/[...op]+api'

export const Route = createFileRoute('/api/ops/$')({
  server: {
    handlers: {
      OPTIONS: ({ request }) => route.OPTIONS(request),
      GET: ({ request }) => route.GET(request),
      POST: ({ request }) => route.POST(request),
    },
  },
})
