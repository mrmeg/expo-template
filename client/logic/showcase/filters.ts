/**
 * Framework-free showcase filtering, grouping, grid packing, route helpers,
 * and cross-registry search shared by Expo (`client/showcase/filters.ts`),
 * NitroUI, and Web (`web-app/`).
 */
import type { BlockCategory, BlockEntry } from "@/client/blocks/types";
import type {
  ScreenTemplateCategory,
  ScreenTemplateEntry,
} from "@/client/templates/types";
import {
  BLOCKS,
  COMPONENTS,
  SCREEN_TEMPLATES,
  type ComponentCategory,
  type ComponentEntry,
} from "@/client/showcase/registry";

// ---------------------------------------------------------------------------
// Category presentation
// ---------------------------------------------------------------------------

/** Chip/section order for component categories, matching mockups/02-components.html. */
export const COMPONENT_CATEGORIES: ComponentCategory[] = [
  "form",
  "feedback",
  "navigation",
  "overlay",
  "layout",
  "media",
  "typography",
];

export const COMPONENT_CATEGORY_LABELS: Record<ComponentCategory, string> = {
  form: "Form",
  feedback: "Feedback",
  navigation: "Navigation",
  overlay: "Overlay",
  layout: "Layout",
  media: "Media",
  typography: "Typography",
};

/** Compact labels for the two-up card meta row, where width is tight. */
export const COMPONENT_CATEGORY_SHORT_LABELS: Record<ComponentCategory, string> = {
  form: "Form",
  feedback: "Feedback",
  navigation: "Nav",
  overlay: "Overlay",
  layout: "Layout",
  media: "Media",
  typography: "Type",
};

export const COMPONENT_CATEGORY_DESCRIPTIONS: Record<ComponentCategory, string> = {
  form: "Inputs, choices, and actions. All controlled, all keyboard-aware.",
  feedback: "Status, progress, and loading states.",
  navigation: "Disclosure and view switching.",
  overlay: "Sheets, dialogs, and floating surfaces that feel native on every platform.",
  layout: "Structure for lists, cards, and metrics.",
  media:
    "Images, video and audio that size and behave the same on iOS, Android and web, with loading and error states, and a full-screen viewer to swipe and zoom through them. Each needs an optional peer, so import by subpath.",
  typography: "Text and iconography, themed and font-overridable per host app.",
};

/** Chip order for block categories, matching mockups/03-blocks.html. */
export const BLOCK_CATEGORIES: BlockCategory[] = [
  "marketing",
  "data",
  "social-proof",
  "auth",
  "content",
];

export const BLOCK_CATEGORY_LABELS: Record<BlockCategory, string> = {
  marketing: "Marketing",
  data: "Data",
  "social-proof": "Social proof",
  auth: "Auth",
  content: "Content",
};

/** Chip order for template categories, matching mockups/04-templates.html. */
export const TEMPLATE_CATEGORIES: ScreenTemplateCategory[] = [
  "marketing",
  "data",
  "content",
  "forms-auth",
  "states",
];

export const TEMPLATE_CATEGORY_LABELS: Record<ScreenTemplateCategory, string> = {
  marketing: "Marketing",
  data: "Data",
  content: "Content",
  "forms-auth": "Forms & auth",
  states: "States",
};

// ---------------------------------------------------------------------------
// Category filtering
// ---------------------------------------------------------------------------

/** The "All" chip every gallery leads with. */
export const ALL_CATEGORIES = "all" as const;

export type CategoryFilter<T extends string> = T | typeof ALL_CATEGORIES;

export function filterComponents(
  category: CategoryFilter<ComponentCategory>,
  entries: readonly ComponentEntry[] = COMPONENTS,
): ComponentEntry[] {
  return category === ALL_CATEGORIES
    ? [...entries]
    : entries.filter((entry) => entry.category === category);
}

export function filterBlocks(
  category: CategoryFilter<BlockCategory>,
  entries: readonly BlockEntry[] = BLOCKS,
): BlockEntry[] {
  return category === ALL_CATEGORIES
    ? [...entries]
    : entries.filter((entry) => entry.category === category);
}

/**
 * Templates in a category. Entries with no `category` only ever appear under
 * "All" — the field is optional so a copied-in template folder still registers.
 */
export function filterTemplates(
  category: CategoryFilter<ScreenTemplateCategory>,
  entries: readonly ScreenTemplateEntry[] = SCREEN_TEMPLATES,
): ScreenTemplateEntry[] {
  return category === ALL_CATEGORIES
    ? [...entries]
    : entries.filter((entry) => entry.category === category);
}

/**
 * `{ [category]: count }` for the chip/section badges. Every category in
 * `keys` gets an entry, including zero counts.
 */
export function countByCategory<C extends string>(
  entries: readonly { category?: C }[],
  keys: readonly C[],
): Record<C, number> {
  const counts = Object.fromEntries(keys.map((key) => [key, 0])) as Record<C, number>;
  for (const entry of entries) {
    if (entry.category && entry.category in counts) counts[entry.category] += 1;
  }
  return counts;
}

/**
 * Components grouped into category sections, in `COMPONENT_CATEGORIES` order.
 * Empty categories are dropped.
 */
export function groupComponentsByCategory(
  entries: readonly ComponentEntry[] = COMPONENTS,
): { category: ComponentCategory; entries: ComponentEntry[] }[] {
  return COMPONENT_CATEGORIES.map((category) => ({
    category,
    entries: entries.filter((entry) => entry.category === category),
  })).filter((group) => group.entries.length > 0);
}

// ---------------------------------------------------------------------------
// Browsing: gallery order, neighbours, back-links, grid rows
// ---------------------------------------------------------------------------

export function componentsInGalleryOrder(
  entries: readonly ComponentEntry[] = COMPONENTS,
): ComponentEntry[] {
  return groupComponentsByCategory(entries).flatMap((group) => group.entries);
}

/** The entries before and after `id` in a list, `undefined` at either end or for an unknown id. */
export function neighbours<T extends { id: string }>(
  id: string,
  entries: readonly T[],
): { previous?: T; next?: T } {
  const index = entries.findIndex((entry) => entry.id === id);
  if (index < 0) return {};
  return { previous: entries[index - 1], next: entries[index + 1] };
}

/** Blocks whose recipe names the component: where it is used, as links back. */
export function blocksUsingComponent(
  componentId: string,
  entries: readonly BlockEntry[] = BLOCKS,
): BlockEntry[] {
  return entries.filter((entry) => entry.recipe.includes(componentId));
}

/** A grid row: one entry across the whole row, or up to `columns` side by side. */
export interface GalleryRow<T> {
  wide: boolean;
  entries: T[];
}

/**
 * Lays entries out in grid rows of `columns`, keeping rows full before placing
 * wide entries so no gap opens above them.
 */
export function packGalleryRows<T>(
  entries: readonly T[],
  columns: number,
  isWide: (entry: T) => boolean,
): GalleryRow<T>[] {
  const rows: GalleryRow<T>[] = [];
  const waiting: T[] = [];
  let open: T[] = [];

  const closeOpen = () => {
    if (open.length > 0) rows.push({ wide: false, entries: open });
    open = [];
  };

  for (const entry of entries) {
    if (isWide(entry) && columns > 1) {
      if (open.length > 0) waiting.push(entry);
      else rows.push({ wide: true, entries: [entry] });
      continue;
    }
    open.push(entry);
    if (open.length === columns) {
      closeOpen();
      for (const wide of waiting.splice(0)) rows.push({ wide: true, entries: [wide] });
    }
  }
  closeOpen();
  for (const wide of waiting) rows.push({ wide: true, entries: [wide] });
  return rows;
}

// ---------------------------------------------------------------------------
// Explore previews
// ---------------------------------------------------------------------------

export const EXPLORE_RAIL_IDS = [
  "Button",
  "Switch",
  "InputOTP",
  "Slider",
  "Badge",
  "Tabs",
  "Progress",
  "Skeleton",
] as const;

export const EXPLORE_BLOCK_SPOTLIGHT_ID = "stat-row";
export const EXPLORE_BLOCK_SPOTLIGHT_HEIGHT = 246;
export const EXPLORE_TEMPLATE_PREVIEW_COUNT = 4;

export function pickComponents(
  ids: readonly string[],
  entries: readonly ComponentEntry[] = COMPONENTS,
): ComponentEntry[] {
  return ids
    .map((id) => entries.find((entry) => entry.id === id))
    .filter((entry): entry is ComponentEntry => entry !== undefined);
}

export function pickSpotlightBlock(
  id: string = EXPLORE_BLOCK_SPOTLIGHT_ID,
  entries: readonly BlockEntry[] = BLOCKS,
): BlockEntry | undefined {
  return entries.find((entry) => entry.id === id) ?? entries[0];
}

// ---------------------------------------------------------------------------
// Gallery routes
// ---------------------------------------------------------------------------

/** Strips Expo Router route groups like `/(main)/(demos)` into clean web paths. */
export function toWebRoute(expoRoute: string): string {
  const stripped = expoRoute.replace(/\/\([^)]+\)/g, "");
  return stripped.length > 0 ? stripped : "/";
}

export const SHOWCASE_ROUTES = {
  components: "/(main)/(demos)/components",
  blocks: "/(main)/(demos)/blocks",
  templates: "/(main)/(demos)/templates",
  looks: "/(main)/(demos)/looks",
  themedShowcase: "/(main)/(demos)/looks/themed-showcase",
  surfaceLab: "/(main)/(demos)/looks/surface-lab",
  materialLab: "/(main)/(demos)/looks/material-lab",
} as const;

export const WEB_SHOWCASE_ROUTES = {
  components: "/components",
  blocks: "/blocks",
  templates: "/templates",
  looks: "/looks",
  themedShowcase: "/looks/themed-showcase",
  surfaceLab: "/looks/surface-lab",
  materialLab: "/looks/material-lab",
} as const;

export type ShowcaseToolIcon = "droplet" | "layers" | "sparkles";

export interface ShowcaseTool {
  id: string;
  label: string;
  description: string;
  icon: ShowcaseToolIcon;
  route: string;
}

export const LOOK_TOOLS: ShowcaseTool[] = [
  {
    id: "themed-showcase",
    label: "Themed showcase",
    description: "Brand palettes and shape presets on live components",
    icon: "droplet",
    route: SHOWCASE_ROUTES.themedShowcase,
  },
  {
    id: "surface-lab",
    label: "Surface lab",
    description: "Surface tiers, alternate ramps and shadow treatments",
    icon: "layers",
    route: SHOWCASE_ROUTES.surfaceLab,
  },
  {
    id: "material-lab",
    label: "Material lab",
    description: "Blurred chrome over moving content and an ambient glow, per platform",
    icon: "sparkles",
    route: SHOWCASE_ROUTES.materialLab,
  },
];

export const WEB_LOOK_TOOLS: ShowcaseTool[] = LOOK_TOOLS.map((tool) => ({
  ...tool,
  route: toWebRoute(tool.route),
}));

export function componentDetailRoute(id: string): string {
  return `${SHOWCASE_ROUTES.components}/${id}`;
}

export function blockDetailRoute(id: string): string {
  return `${SHOWCASE_ROUTES.blocks}/${id}`;
}

export function lookRoute(id: string): string {
  return `${SHOWCASE_ROUTES.looks}/${id}`;
}

export function webComponentDetailRoute(id: string): string {
  return `${WEB_SHOWCASE_ROUTES.components}/${id}`;
}

export function webBlockDetailRoute(id: string): string {
  return `${WEB_SHOWCASE_ROUTES.blocks}/${id}`;
}

export function webLookRoute(id: string): string {
  return `${WEB_SHOWCASE_ROUTES.looks}/${id}`;
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export type SearchHitKind = "component" | "block" | "template" | "look" | "tool";

export interface SearchHit {
  kind: SearchHitKind;
  id: string;
  label: string;
  description?: string;
  categoryLabel?: string;
  route: string;
}

export interface SearchableLook {
  id: string;
  name: string;
  description?: string;
}

export type LookSearchInput = SearchableLook | { look: SearchableLook };

function unwrapLook(entry: LookSearchInput): SearchableLook {
  return "look" in entry ? entry.look : entry;
}

function matches(haystack: string | undefined, needle: string): boolean {
  return Boolean(haystack && haystack.toLowerCase().includes(needle));
}

export function searchRegistries(
  query: string,
  registries: {
    components?: readonly ComponentEntry[];
    blocks?: readonly BlockEntry[];
    templates?: readonly ScreenTemplateEntry[];
    looks?: readonly LookSearchInput[];
    /** Transform routes (for example `toWebRoute` in the React DOM web app). */
    normalizeRoute?: (route: string) => string;
  } = {},
): SearchHit[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const {
    components = COMPONENTS,
    blocks = BLOCKS,
    templates = SCREEN_TEMPLATES,
    looks = [],
    normalizeRoute = (route: string) => route,
  } = registries;

  const hits: SearchHit[] = [];

  for (const entry of components) {
    if (matches(entry.id, needle) || matches(entry.category, needle)) {
      hits.push({
        kind: "component",
        id: entry.id,
        label: entry.id,
        description: entry.importPath,
        categoryLabel: COMPONENT_CATEGORY_LABELS[entry.category],
        route: normalizeRoute(componentDetailRoute(entry.id)),
      });
    }
  }

  for (const entry of blocks) {
    const inRecipe = entry.recipe.some((component) => matches(component, needle));
    if (
      matches(entry.id, needle) ||
      matches(entry.label, needle) ||
      matches(entry.description, needle) ||
      matches(entry.category, needle) ||
      inRecipe
    ) {
      hits.push({
        kind: "block",
        id: entry.id,
        label: entry.label,
        description: entry.description,
        categoryLabel: BLOCK_CATEGORY_LABELS[entry.category],
        route: normalizeRoute(blockDetailRoute(entry.id)),
      });
    }
  }

  for (const entry of templates) {
    if (
      matches(entry.id, needle) ||
      matches(entry.label, needle) ||
      matches(entry.description, needle) ||
      matches(entry.category, needle)
    ) {
      hits.push({
        kind: "template",
        id: entry.id,
        label: entry.label,
        description: entry.description,
        categoryLabel: entry.category
          ? TEMPLATE_CATEGORY_LABELS[entry.category]
          : undefined,
        route: normalizeRoute(entry.route),
      });
    }
  }

  for (const rawLook of looks) {
    const look = unwrapLook(rawLook);
    if (matches(look.id, needle) || matches(look.name, needle) || matches(look.description, needle)) {
      hits.push({
        kind: "look",
        id: look.id,
        label: look.name,
        description: look.description,
        categoryLabel: "Look",
        route: normalizeRoute(lookRoute(look.id)),
      });
    }
  }

  for (const tool of LOOK_TOOLS) {
    if (matches(tool.id, needle) || matches(tool.label, needle) || matches(tool.description, needle)) {
      hits.push({
        kind: "tool",
        id: tool.id,
        label: tool.label,
        description: tool.description,
        categoryLabel: "Tool",
        route: normalizeRoute(tool.route),
      });
    }
  }

  return hits;
}
