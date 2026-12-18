/** The route table `bundler/template.ts` builds from the repository's `app/` directory. */
declare module 'virtual:app-routes' {
  import type { ComponentType } from 'react'

  const routes: { name: string; load: () => Promise<{ default: ComponentType }> }[]
  export default routes
}

declare module 'original:*'
