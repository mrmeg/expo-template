/**
 * Production entry: `bun run start`, after `bun run build`.
 *
 * The same request handler the Expo web build runs behind
 * (`server/http/createHandler.ts`): CORS, rate limits, compression, static
 * caching and security headers. Only the renderer behind it differs. There it
 * is Expo Server; here it is the TanStack Start build in `dist/server`, which
 * answers the pages and the `/api` routes, while `dist/client` holds the
 * static files.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createHandler, type PeerInfo } from '../server/http/createHandler'
import { loadEnvFiles } from './env'

declare const Bun: {
  serve(options: { port: number; fetch(request: Request, server: PeerInfo): Response | Promise<Response> }): unknown
}

interface StartServer {
  fetch(request: Request): Response | Promise<Response>
}

const root = dirname(fileURLToPath(import.meta.url))

// The repository's settings (DATABASE_URL, Stripe, …), then this app's own. Before the build loads: it reads them.
loadEnvFiles([join(root, '..'), root], 'production')

const build = join(root, 'dist', 'server', 'server.js')
const app = ((await import(build)) as { default: StartServer }).default

const handler = createHandler({
  clientDir: join(root, 'dist', 'client'),
  // `createHandler` names this for the Expo adapter; any fetch handler fits.
  expoHandler: request => app.fetch(request),
})

const port = Number(process.env.PORT || 3000)
Bun.serve({ port, fetch: handler })
console.log(`Web app listening on port ${port}`)

// Render one page now, so the first visitor does not pay for the cold start.
void Promise.resolve(app.fetch(new Request(`http://127.0.0.1:${port}/`)))
  .then(response => response.body?.cancel())
  .catch(error => console.error('Warmup render failed:', error))
