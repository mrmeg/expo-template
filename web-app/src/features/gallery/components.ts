/**
 * The gallery's data. The list of components, their categories and what each
 * is for come from the Expo app's registry (`client/showcase/registry.ts`,
 * `docs.generated.ts`), so the three apps show one catalog. What the web app
 * adds is the demo: `demos/<Id>.tsx`, found by name. A component with a demo
 * file is in the web kit; one without is listed as not built.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

import { COMPONENT_PURPOSE, type ComponentPurpose } from '@/client/showcase/docs.generated'
import { COMPONENTS, type ComponentCategory, type ComponentEntry } from '@/client/showcase/registry'

/** Where the web kit's name differs from the Expo kit's. */
const WEB_NAMES: Record<string, string> = { StyledText: 'Text' }

export const CATEGORIES: readonly ComponentCategory[] = ['form', 'navigation', 'overlay', 'feedback', 'layout', 'media', 'typography']

const DEMO_LOADERS = import.meta.glob<{ default: ComponentType }>('./demos/*.tsx')

/** One lazy component per demo file, so a detail page loads its own demo and no other. */
const DEMOS: Record<string, LazyExoticComponent<ComponentType>> = {}
for (const [path, load] of Object.entries(DEMO_LOADERS)) {
  const id = /\/([^/]+)\.tsx$/.exec(path)?.[1]
  if (id !== undefined) DEMOS[id] = lazy(load)
}

export interface GalleryComponent {
  /** The registry's id, and the detail page's address: `/components/<id>`. */
  id: string
  /** The name to import from `~/kit`. */
  name: string
  category: ComponentCategory
  purpose: ComponentPurpose | undefined
  /** The demo, when the web kit draws this component. */
  Demo: LazyExoticComponent<ComponentType> | undefined
}

function describe(entry: ComponentEntry): GalleryComponent {
  return {
    id: entry.id,
    name: WEB_NAMES[entry.id] ?? entry.id,
    category: entry.category,
    purpose: COMPONENT_PURPOSE[entry.id],
    Demo: DEMOS[entry.id],
  }
}

export const GALLERY: readonly GalleryComponent[] = COMPONENTS.map(describe)

export function findComponent(id: string): GalleryComponent | undefined {
  return GALLERY.find(component => component.id === id)
}
