/**
 * Production Bun server wrapper for a `@mrmeg/web-ui` + TanStack Start web app.
 *
 * Loads `.env*` files from `[repoRoot, root]` before importing `dist/server/server.js`,
 * wires the host repository's `createHandler` (CORS, rate limits, compression,
 * static caching, security headers) when supplied or falls back to a built-in
 * static + SSR handler, serves the optional same-origin FFmpeg worker, and warms
 * up the first render on startup.
 */
import { statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

import { loadEnvFiles } from '../vite/env.ts'

export { loadEnvFiles } from '../vite/env.ts'

interface BunServeRuntime {
  serve(options: {
    port: number
    fetch(request: Request, server: unknown): Response | Promise<Response>
  }): { stop?: () => void }
  file(path: string): Blob & { exists(): Promise<boolean> }
}

interface StartServer {
  fetch(request: Request): Response | Promise<Response>
}

export interface FfmpegWorkerAsset {
  url: string
  contents: string
}

export interface WebHandlerFactoryOptions {
  clientDir: string
  expoHandler: (request: Request) => Response | Promise<Response>
  ffmpegWorker: FfmpegWorkerAsset | null
}

export type WebHandlerFactory = (
  options: WebHandlerFactoryOptions,
) => (request: Request, server?: never) => Response | Promise<Response>

export interface WebServerOptions {
  /** Root directory of the web app (where `dist/client` and `dist/server/server.js` live). */
  root: string
  /** Root directory of the shared repository (for `.env*` files and optional `server/ffmpegWorker.js`). Defaults to `resolve(root, '..')`. */
  repoRoot?: string
  /** Port to listen on. Defaults to `Number(process.env.PORT || 3000)`. */
  port?: number
  /** Env mode for `.env*` loading. Defaults to `'production'`. */
  mode?: string
  /** Static client output directory. Defaults to `join(root, 'dist', 'client')`. */
  clientDir?: string
  /** Built TanStack Start server entry. Defaults to `join(root, 'dist', 'server', 'server.js')`. */
  serverEntry?: string
  /**
   * Optional request handler wrapper (such as `createHandler` from
   * `server/http/createHandler.ts`) providing CORS, rate limits, precompressed
   * static serving, and security headers. When omitted, a minimal static + SSR
   * handler is used.
   */
  createHandler?: WebHandlerFactory
  /** Path fetched once on startup to warm up SSR, or `false` to disable. Defaults to `'/'`. */
  warmupPath?: string | false
  /** Label printed on startup. Defaults to `'Web app'`. */
  label?: string
}

export interface WebServerInstance {
  port: number
  fetch: (request: Request, server?: unknown) => Response | Promise<Response>
  /** Starts `Bun.serve` on `port` and runs the optional warmup request. */
  start: () => unknown
  /** Runs a single warmup SSR render against `warmupPath`. */
  warmup: () => Promise<void>
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function tryLoadFfmpegWorker(repoRoot: string): FfmpegWorkerAsset | null {
  const scriptPath = join(repoRoot, 'server', 'ffmpegWorker.js')
  if (!isFile(scriptPath)) return null
  try {
    const requireFromRepo = createRequire(join(repoRoot, 'package.json'))
    const { FFMPEG_WORKER_URL, loadFfmpegWorker } = requireFromRepo('./server/ffmpegWorker.js') as {
      FFMPEG_WORKER_URL: string
      loadFfmpegWorker: (baseDir: string) => { contents: string } | null
    }
    const worker = loadFfmpegWorker(repoRoot)
    return worker ? { url: FFMPEG_WORKER_URL, contents: worker.contents } : null
  } catch {
    return null
  }
}

function createDefaultFetch(
  clientDir: string,
  app: StartServer,
  ffmpegWorker: FfmpegWorkerAsset | null,
): (request: Request) => Response | Promise<Response> {
  const resolvedClientDir = resolve(clientDir)
  return async (request: Request) => {
    const url = new URL(request.url)
    if (ffmpegWorker && (request.method === 'GET' || request.method === 'HEAD') && url.pathname === ffmpegWorker.url) {
      return new Response(request.method === 'HEAD' ? null : ffmpegWorker.contents, {
        status: 200,
        headers: {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      })
    }
    if (request.method === 'GET' || request.method === 'HEAD') {
      const candidate = resolve(resolvedClientDir, `.${url.pathname}`)
      if (candidate.startsWith(`${resolvedClientDir}/`) && isFile(candidate)) {
        const bunRuntime = (globalThis as { Bun?: BunServeRuntime }).Bun
        if (bunRuntime) {
          const file = bunRuntime.file(candidate)
          return new Response(request.method === 'HEAD' ? null : file)
        }
      }
    }
    return app.fetch(request)
  }
}

export async function createWebServer(options: WebServerOptions): Promise<WebServerInstance> {
  const root = options.root
  const repoRoot = options.repoRoot ?? resolve(root, '..')
  const mode = options.mode ?? 'production'
  const clientDir = options.clientDir ?? join(root, 'dist', 'client')
  const serverEntry = options.serverEntry ?? join(root, 'dist', 'server', 'server.js')
  const warmupPath = options.warmupPath ?? '/'
  const label = options.label ?? 'Web app'

  // Load repository settings then app settings before importing the server build.
  loadEnvFiles([repoRoot, root], mode)

  const port = options.port ?? Number(process.env.PORT || 3000)
  const app = ((await import(serverEntry)) as { default: StartServer }).default
  const ffmpegWorker = tryLoadFfmpegWorker(repoRoot)

  const handler: (request: Request, server?: unknown) => Response | Promise<Response> = options.createHandler
    ? (options.createHandler({
        clientDir,
        expoHandler: req => app.fetch(req),
        ffmpegWorker,
      }) as (request: Request, server?: unknown) => Response | Promise<Response>)
    : createDefaultFetch(clientDir, app, ffmpegWorker)

  const warmup = async (): Promise<void> => {
    if (warmupPath === false) return
    try {
      const response = await app.fetch(new Request(`http://127.0.0.1:${port}${warmupPath}`))
      await response.body?.cancel()
    } catch (error) {
      console.error('Warmup render failed:', error)
    }
  }

  const start = () => {
    const bunRuntime = (globalThis as { Bun?: BunServeRuntime }).Bun
    if (!bunRuntime) {
      throw new Error('createWebServer().start() requires the Bun runtime.')
    }
    const instance = bunRuntime.serve({ port, fetch: handler })
    console.log(`${label} listening on port ${port}`)
    void warmup()
    return instance
  }

  return { port, fetch: handler, start, warmup }
}
