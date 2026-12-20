/** `react-dom` has no meaning off the web; the kit's web portal is never mounted here. */
import type { ReactNode } from 'react'

export function createPortal(children: ReactNode): ReactNode {
  return children
}

export function flushSync<T>(run: () => T): T {
  return run()
}
