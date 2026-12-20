/**
 * Showcase filtering + search.
 *
 * Re-exports the framework-free logic from `client/logic/showcase/filters.ts`,
 * wiring `DEMO_LOOKS` as the default look list for `searchRegistries`.
 */
import type { BlockEntry } from "@/client/blocks/types";
import type { ScreenTemplateEntry } from "@/client/templates/types";
import {
  searchRegistries as searchRegistriesCore,
  type SearchHit,
} from "@/client/logic/showcase/filters";

import { DEMO_LOOKS, type DemoLook } from "./looks";
import type { ComponentEntry } from "./registry";

export {
  ALL_CATEGORIES,
  BLOCK_CATEGORIES,
  BLOCK_CATEGORY_LABELS,
  COMPONENT_CATEGORIES,
  COMPONENT_CATEGORY_DESCRIPTIONS,
  COMPONENT_CATEGORY_LABELS,
  COMPONENT_CATEGORY_SHORT_LABELS,
  EXPLORE_BLOCK_SPOTLIGHT_HEIGHT,
  EXPLORE_BLOCK_SPOTLIGHT_ID,
  EXPLORE_RAIL_IDS,
  EXPLORE_TEMPLATE_PREVIEW_COUNT,
  LOOK_TOOLS,
  SHOWCASE_ROUTES,
  TEMPLATE_CATEGORIES,
  TEMPLATE_CATEGORY_LABELS,
  WEB_LOOK_TOOLS,
  WEB_SHOWCASE_ROUTES,
  blockDetailRoute,
  blocksUsingComponent,
  componentDetailRoute,
  componentsInGalleryOrder,
  countByCategory,
  filterBlocks,
  filterComponents,
  filterTemplates,
  groupComponentsByCategory,
  lookRoute,
  neighbours,
  packGalleryRows,
  pickComponents,
  pickSpotlightBlock,
  toWebRoute,
  webBlockDetailRoute,
  webComponentDetailRoute,
  webLookRoute,
  type CategoryFilter,
  type GalleryRow,
  type LookSearchInput,
  type SearchHit,
  type SearchHitKind,
  type SearchableLook,
  type ShowcaseTool,
  type ShowcaseToolIcon,
} from "@/client/logic/showcase/filters";

export function searchRegistries(
  query: string,
  registries: {
    components?: ComponentEntry[];
    blocks?: BlockEntry[];
    templates?: ScreenTemplateEntry[];
    looks?: DemoLook[];
    normalizeRoute?: (route: string) => string;
  } = {},
): SearchHit[] {
  return searchRegistriesCore(query, {
    ...registries,
    looks: registries.looks ?? DEMO_LOOKS,
  });
}
