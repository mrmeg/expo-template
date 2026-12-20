/**
 * Production entry: `bun run start`, after `bun run build`.
 *
 * Uses `@mrmeg/web-ui/server` with the repository's shared Bun request handler
 * (`server/http/createHandler.ts`) for CORS, rate limits, compression, static
 * caching, and security headers.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createWebServer } from '@mrmeg/web-ui/server'

import { createHandler } from '../server/http/createHandler'

const root = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(root, '..')

const server = await createWebServer({
  root,
  repoRoot,
  createHandler,
})
server.start()
