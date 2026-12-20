// Copied from client/showcase/filters.ts: move to client/logic/ (issue #316).
/**
 * Showcase filtering, grouping, grid packing, route normalization, and
 * cross-registry search, matching Expo's `client/showcase/filters.ts`.
 */
import type { BlockCategory, BlockEntry } from '@/client/blocks/types'
import {
  BLOCKS,
  COMPONENTS,
  SCREEN_TEMPLATES,
  type ComponentCategory,
  type ComponentEntry,
} from '@/client/showcase/registry'
import type { ScreenTemplateCategory, ScreenTemplateEntry } from '@/client/templates/types'

import { DEMO_LOOKS, type LookSummary } from './looksData'

/** Strips Expo Router route groups like `/(main)/(demos)` into clean web paths. */
export function toWebRoute(expoRoute: string): string {
  const stripped = expoRoute.replace(/\/\([^)]+\)/g, '')
  return stripped.length > 0 ? stripped : '/'
}

export const COMPONENT_CATEGORIES: ComponentCategory[] = [
  'form',
  'feedback',
  'navigation',
  'overlay',
  'layout',
  'media',
  'typography',
]

export const COMPONENT_CATEGORY_LABELS: Record<ComponentCategory, string> = {
  form: 'Form',
  feedback: 'Feedback',
  navigation: 'Navigation',
  overlay: 'Overlay',
  layout: 'Layout',
  media: 'Media',
  typography: 'Typography',
}

export const COMPONENT_CATEGORY_DESCRIPTIONS: Record<ComponentCategory, string> = {
  form: 'Inputs, choices, and actions. All controlled, all keyboard-aware.',
  feedback: 'Status, progress, and loading states.',
  navigation: 'Disclosure and view switching.',
  overlay: 'Sheets, dialogs, and floating surfaces that feel native on every platform.',
  layout: 'Structure for lists, cards, and metrics.',
  media:
    'Images, video and audio that size and behave the same on iOS, Android and web, with loading and error states, and a full-screen viewer to swipe and zoom through them. Each needs an optional peer, so import by subpath.',
  typography: 'Text and iconography, themed and font-overridable per host app.',
}

export const BLOCK_CATEGORIES: BlockCategory[] = [
  'marketing',
  'data',
  'social-proof',
  'auth',
  'content',
]

export const BLOCK_CATEGORY_LABELS: Record<BlockCategory, string> = {
  marketing: 'Marketing',
  data: 'Data',
  'social-proof': 'Social proof',
  auth: 'Auth',
  content: 'Content',
}

export const TEMPLATE_CATEGORIES: ScreenTemplateCategory[] = [
  'marketing',
  'data',
  'content',
  'forms-auth',
  'states',
]

export const TEMPLATE_CATEGORY_LABELS: Record<ScreenTemplateCategory, string> = {
  marketing: 'Marketing',
  data: 'Data',
  content: 'Content',
  'forms-auth': 'Forms & auth',
  states: 'States',
}

export const ALL_CATEGORIES = 'all' as const
export type CategoryFilter<T extends string> = T | typeof ALL_CATEGORIES

export function filterComponents(
  category: CategoryFilter<ComponentCategory>,
  entries: ComponentEntry[] = COMPONENTS,
): ComponentEntry[] {
  return category === ALL_CATEGORIES
    ? [...entries]
    : entries.filter(entry => entry.category === category)
}

export function countByCategory<C extends string>(
  entries: { category?: C }[],
  keys: readonly C[],
): Record<C, number> {
  const counts = Object.fromEntries(keys.map(key => [key, 0])) as Record<C, number>
  for (const entry of entries) {
    if (entry.category && entry.category in counts) counts[entry.category] += 1
  }
  return counts
}

export function groupComponentsByCategory(
  entries: ComponentEntry[] = COMPONENTS,
): { category: ComponentCategory; entries: ComponentEntry[] }[] {
  return COMPONENT_CATEGORIES.map(category => ({
    category,
    entries: entries.filter(entry => entry.category === category),
  })).filter(group => group.entries.length > 0)
}

export function componentsInGalleryOrder(entries: ComponentEntry[] = COMPONENTS): ComponentEntry[] {
  return groupComponentsByCategory(entries).flatMap(group => group.entries)
}

export function neighbours<T extends { id: string }>(
  id: string,
  entries: readonly T[],
): { previous?: T; next?: T } {
  const index = entries.findIndex(entry => entry.id === id)
  if (index < 0) return {}
  return { previous: entries[index - 1], next: entries[index + 1] }
}

export function blocksUsingComponent(componentId: string, entries: BlockEntry[] = BLOCKS): BlockEntry[] {
  return entries.filter(entry => entry.recipe.includes(componentId))
}

export interface GalleryRow<T> {
  wide: boolean
  entries: T[]
}

export function packGalleryRows<T>(
  entries: readonly T[],
  columns: number,
  isWide: (entry: T) => boolean,
): GalleryRow<T>[] {
  const rows: GalleryRow<T>[] = []
  const waiting: T[] = []
  let open: T[] = []

  const closeOpen = () => {
    if (open.length > 0) rows.push({ wide: false, entries: open })
    open = []
  }

  for (const entry of entries) {
    if (isWide(entry) && columns > 1) {
      if (open.length > 0) waiting.push(entry)
      else rows.push({ wide: true, entries: [entry] })
      continue
    }
    open.push(entry)
    if (open.length === columns) {
      closeOpen()
      for (const wide of waiting.splice(0)) rows.push({ wide: true, entries: [wide] })
    }
  }
  closeOpen()
  for (const wide of waiting) rows.push({ wide: true, entries: [wide] })
  return rows
}

export const EXPLORE_RAIL_IDS = [
  'Button',
  'Switch',
  'InputOTP',
  'Slider',
  'Badge',
  'Tabs',
  'Progress',
  'Skeleton',
] as const

export const EXPLORE_BLOCK_SPOTLIGHT_ID = 'stat-row'
export const EXPLORE_BLOCK_SPOTLIGHT_HEIGHT = 246
export const EXPLORE_TEMPLATE_PREVIEW_COUNT = 4

export function pickComponents(
  ids: readonly string[],
  entries: ComponentEntry[] = COMPONENTS,
): ComponentEntry[] {
  return ids
    .map(id => entries.find(entry => entry.id === id))
    .filter((entry): entry is ComponentEntry => entry !== undefined)
}

export function pickSpotlightBlock(
  id: string = EXPLORE_BLOCK_SPOTLIGHT_ID,
  entries: BlockEntry[] = BLOCKS,
): BlockEntry | undefined {
  return entries.find(entry => entry.id === id) ?? entries[0]
}

export const SHOWCASE_ROUTES = {
  components: '/components',
  blocks: '/blocks',
  templates: '/templates',
  looks: '/looks',
  themedShowcase: '/looks/themed-showcase',
  surfaceLab: '/looks/surface-lab',
  materialLab: '/looks/material-lab',
} as const

export interface ShowcaseTool {
  id: string
  label: string
  description: string
  icon: string
  route: string
}

export const LOOK_TOOLS: ShowcaseTool[] = [
  {
    id: 'themed-showcase',
    label: 'Themed showcase',
    description: 'Brand palettes and shape presets on live components',
    icon: 'droplet',
    route: SHOWCASE_ROUTES.themedShowcase,
  },
  {
    id: 'surface-lab',
    label: 'Surface lab',
    description: 'Surface tiers, alternate ramps and shadow treatments',
    icon: 'layers',
    route: SHOWCASE_ROUTES.surfaceLab,
  },
  {
    id: 'material-lab',
    label: 'Material lab',
    description: 'Blurred chrome over moving content and an ambient glow, per platform',
    icon: 'sparkles',
    route: SHOWCASE_ROUTES.materialLab,
  },
]

export function componentDetailRoute(id: string): string {
  return `${SHOWCASE_ROUTES.components}/${id}`
}

export function blockDetailRoute(id: string): string {
  return `${SHOWCASE_ROUTES.blocks}/${id}`
}

export function lookRoute(id: string): string {
  return `${SHOWCASE_ROUTES.looks}/${id}`
}

export type SearchHitKind = 'component' | 'block' | 'template' | 'look' | 'tool'

export interface SearchHit {
  kind: SearchHitKind
  id: string
  label: string
  description?: string
  categoryLabel?: string
  route: string
}

function matches(haystack: string | undefined, needle: string): boolean {
  return Boolean(haystack && haystack.toLowerCase().includes(needle))
}

export function searchRegistries(
  query: string,
  registries: {
    components?: ComponentEntry[]
    blocks?: BlockEntry[]
    templates?: ScreenTemplateEntry[]
    looks?: readonly LookSummary[]
  } = {},
): SearchHit[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []

  const {
    components = COMPONENTS,
    blocks = BLOCKS,
    templates = SCREEN_TEMPLATES,
    looks = DEMO_LOOKS,
  } = registries

  const hits: SearchHit[] = []

  for (const entry of components) {
    if (matches(entry.id, needle) || matches(entry.category, needle)) {
      hits.push({
        kind: 'component',
        id: entry.id,
        label: entry.id,
        description: entry.importPath,
        categoryLabel: COMPONENT_CATEGORY_LABELS[entry.category],
        route: componentDetailRoute(entry.id),
      })
    }
  }

  for (const entry of blocks) {
    const inRecipe = entry.recipe.some(component => matches(component, needle))
    if (
      matches(entry.id, needle)
      || matches(entry.label, needle)
      || matches(entry.description, needle)
      || matches(entry.category, needle)
      || inRecipe
    ) {
      hits.push({
        kind: 'block',
        id: entry.id,
        label: entry.label,
        description: entry.description,
        categoryLabel: BLOCK_CATEGORY_LABELS[entry.category],
        route: blockDetailRoute(entry.id),
      })
    }
  }

  for (const entry of templates) {
    if (
      matches(entry.id, needle)
      || matches(entry.label, needle)
      || matches(entry.description, needle)
      || matches(entry.category, needle)
    ) {
      hits.push({
        kind: 'template',
        id: entry.id,
        label: entry.label,
        description: entry.description,
        categoryLabel: entry.category ? TEMPLATE_CATEGORY_LABELS[entry.category] : undefined,
        route: toWebRoute(entry.route),
      })
    }
  }

  for (const look of looks) {
    if (matches(look.id, needle) || matches(look.name, needle) || matches(look.description, needle)) {
      hits.push({
        kind: 'look',
        id: look.id,
        label: look.name,
        description: look.description,
        categoryLabel: 'Look',
        route: lookRoute(look.id),
      })
    }
  }

  for (const tool of LOOK_TOOLS) {
    if (matches(tool.id, needle) || matches(tool.label, needle) || matches(tool.description, needle)) {
      hits.push({
        kind: 'tool',
        id: tool.id,
        label: tool.label,
        description: tool.description,
        categoryLabel: 'Tool',
        route: tool.route,
      })
    }
  }

  return hits
}
