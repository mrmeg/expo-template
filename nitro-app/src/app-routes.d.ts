/** The route table `bundler/template.ts` builds from the repository's `app/` directory. */
declare module 'virtual:app-routes' {
  import type { ComponentType } from 'react'

  const routes: { name: string; load: () => Promise<{ default: ComponentType }> }[]
  export default routes
}

/** Where `rn/debug.ts` posts log lines and polls for commands: the dev server's port plus ten. */
declare module 'virtual:dev-sink' {
  const address: string
  export default address
}

declare module 'original:*'
