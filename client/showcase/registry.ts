/**
 * Template registry.
 *
 * Single source of truth for the screen templates, blocks, demos, and
 * design-system components the template ships with. Explore and the three
 * galleries derive every count, card, and filter from here, so adding or
 * removing an asset is a one-place change instead of a multi-file edit.
 *
 * Keep entries small, typed, and serializable — this is data, not UI, and a
 * script or a server route has to be able to read it. UI lives in
 * `client/showcase/ExploreScreen.tsx` (Explore), the galleries under
 * `app/(main)/(demos)/{components,blocks,templates}/`.
 * Anything that renders JSX per id lives beside it in `client/showcase/`
 * (`previews.tsx`, `blockStages.tsx`, `details.tsx`), keyed by the same id.
 */

import type { IconName } from "@mrmeg/expo-ui/components/Icon";

import { BLOCKS } from "@/client/blocks/registry.generated";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type {
  ScreenTemplateEntry,
  ScreenTemplateCategory,
} from "@/client/templates/types";
export type { BlockEntry, BlockCategory } from "@/client/blocks/types";

export interface DemoEntry {
  id: string;
  route: string;
  label: string;
  icon: IconName;
}

export interface ComponentEntry {
  /** Stable identifier (PascalCase by convention). */
  id: string;
  /** Module path under `@mrmeg/expo-ui/components/`. */
  importPath: string;
  /** Loose grouping for future filtering — keeps the registry expressive without dictating UI. */
  category: ComponentCategory;
}

export type ComponentCategory =
  | "form"
  | "feedback"
  | "navigation"
  | "overlay"
  | "layout"
  | "media"
  | "typography";

// ---------------------------------------------------------------------------
// Screen templates — drive the Explore grid
// ---------------------------------------------------------------------------

// Generated from `client/templates/*/meta.ts` by `bun run gen:templates`.
// Add or remove a template folder and regenerate — no edit here.
export { SCREEN_TEMPLATES } from "@/client/templates/registry.generated";

// ---------------------------------------------------------------------------
// Blocks — composed sections between a component and a full screen template
// ---------------------------------------------------------------------------

// Generated from `client/blocks/*/meta.ts` by `bun run gen:blocks`.
// Add or remove a block folder and regenerate — no edit here.
// Imported rather than re-exported straight through because `getBlockCount()`
// below needs a local binding.
export { BLOCKS };

// ---------------------------------------------------------------------------
// Demos & tools — drive the Explore "Demos & tools" section
// ---------------------------------------------------------------------------

export const DEMOS: DemoEntry[] = [
  { id: "media-lab", route: "/(main)/(demos)/media-lab", icon: "film", label: "Media lab" },
  { id: "form-validation", route: "/(main)/(demos)/form-demo", icon: "pencil", label: "Form validation" },
  { id: "auth", route: "/(main)/(demos)/auth-demo", icon: "shield", label: "Auth demo" },
  { id: "server-alpha", route: "/(main)/(demos)/server-alpha", icon: "server", label: "Server alpha" },
  { id: "tasks", route: "/(main)/(demos)/tasks", icon: "circle-check-big", label: "Tasks" },
  { id: "developer", route: "/(main)/(demos)/developer", icon: "terminal", label: "Developer tools" },
  { id: "onboarding", route: "/(main)/(demos)/onboarding", icon: "navigation", label: "Onboarding" },
];

// ---------------------------------------------------------------------------
// Components — drive the components gallery and the Explore rail
// ---------------------------------------------------------------------------

/**
 * UI components from `@mrmeg/expo-ui/components/` that the showcase exposes.
 * Leaves out the ones with nothing to see or press on a page of their own:
 * - `UIProvider`, `Hydrated`, `WebPortal`, `StatusBar`, `DismissKeyboard` and
 *   `KeyboardAvoidingView` draw nothing themselves.
 * - `Screen` and `MaxWidthContainer` are the page around the content. Every page
 *   here is a `Screen`; a width cap inside a stage narrower than it shows nothing.
 */
export const COMPONENTS: ComponentEntry[] = [
  { id: "Accordion", importPath: "@mrmeg/expo-ui/components/Accordion", category: "navigation" },
  { id: "Alert", importPath: "@mrmeg/expo-ui/components/Alert", category: "feedback" },
  { id: "AnimatedView", importPath: "@mrmeg/expo-ui/components/AnimatedView", category: "layout" },
  { id: "AudioPlayer", importPath: "@mrmeg/expo-ui/components/AudioPlayer", category: "media" },
  { id: "Avatar", importPath: "@mrmeg/expo-ui/components/Avatar", category: "layout" },
  { id: "Badge", importPath: "@mrmeg/expo-ui/components/Badge", category: "feedback" },
  { id: "BottomSheet", importPath: "@mrmeg/expo-ui/components/BottomSheet", category: "overlay" },
  { id: "Button", importPath: "@mrmeg/expo-ui/components/Button", category: "form" },
  { id: "Card", importPath: "@mrmeg/expo-ui/components/Card", category: "layout" },
  { id: "Carousel", importPath: "@mrmeg/expo-ui/components/Carousel", category: "layout" },
  { id: "Checkbox", importPath: "@mrmeg/expo-ui/components/Checkbox", category: "form" },
  { id: "Collapsible", importPath: "@mrmeg/expo-ui/components/Collapsible", category: "navigation" },
  { id: "Dialog", importPath: "@mrmeg/expo-ui/components/Dialog", category: "overlay" },
  { id: "Drawer", importPath: "@mrmeg/expo-ui/components/Drawer", category: "overlay" },
  { id: "DropdownMenu", importPath: "@mrmeg/expo-ui/components/DropdownMenu", category: "overlay" },
  { id: "EmptyState", importPath: "@mrmeg/expo-ui/components/EmptyState", category: "feedback" },
  { id: "ErrorBoundary", importPath: "@mrmeg/expo-ui/components/ErrorBoundary", category: "feedback" },
  // An overlay: chrome that floats over content, not a surface around it.
  { id: "Glass", importPath: "@mrmeg/expo-ui/components/Glass", category: "overlay" },
  { id: "Icon", importPath: "@mrmeg/expo-ui/components/Icon", category: "typography" },
  { id: "IconButton", importPath: "@mrmeg/expo-ui/components/IconButton", category: "form" },
  { id: "Image", importPath: "@mrmeg/expo-ui/components/Image", category: "media" },
  { id: "InputOTP", importPath: "@mrmeg/expo-ui/components/InputOTP", category: "form" },
  { id: "Item", importPath: "@mrmeg/expo-ui/components/Item", category: "layout" },
  { id: "Label", importPath: "@mrmeg/expo-ui/components/Label", category: "form" },
  { id: "MediaControlButton", importPath: "@mrmeg/expo-ui/components/MediaControlButton", category: "media" },
  { id: "MediaGrid", importPath: "@mrmeg/expo-ui/components/MediaGrid", category: "media" },
  { id: "MediaScrubber", importPath: "@mrmeg/expo-ui/components/MediaScrubber", category: "media" },
  { id: "MediaSelectionBar", importPath: "@mrmeg/expo-ui/components/MediaSelectionBar", category: "media" },
  { id: "MediaTile", importPath: "@mrmeg/expo-ui/components/MediaTile", category: "media" },
  { id: "MediaViewer", importPath: "@mrmeg/expo-ui/components/MediaViewer", category: "media" },
  { id: "Notification", importPath: "@mrmeg/expo-ui/components/Notification", category: "feedback" },
  { id: "Popover", importPath: "@mrmeg/expo-ui/components/Popover", category: "overlay" },
  { id: "Progress", importPath: "@mrmeg/expo-ui/components/Progress", category: "feedback" },
  { id: "RadioGroup", importPath: "@mrmeg/expo-ui/components/RadioGroup", category: "form" },
  { id: "SectionHeader", importPath: "@mrmeg/expo-ui/components/SectionHeader", category: "layout" },
  // Categorised as navigation, not form: it switches which view you're looking
  // at (List / Grid / Map) rather than collecting a value to submit.
  { id: "SegmentedControl", importPath: "@mrmeg/expo-ui/components/SegmentedControl", category: "navigation" },
  { id: "Select", importPath: "@mrmeg/expo-ui/components/Select", category: "form" },
  { id: "Separator", importPath: "@mrmeg/expo-ui/components/Separator", category: "layout" },
  { id: "Skeleton", importPath: "@mrmeg/expo-ui/components/Skeleton", category: "feedback" },
  { id: "Slider", importPath: "@mrmeg/expo-ui/components/Slider", category: "form" },
  { id: "StatCard", importPath: "@mrmeg/expo-ui/components/StatCard", category: "layout" },
  { id: "StyledText", importPath: "@mrmeg/expo-ui/components/StyledText", category: "typography" },
  { id: "Switch", importPath: "@mrmeg/expo-ui/components/Switch", category: "form" },
  { id: "Tabs", importPath: "@mrmeg/expo-ui/components/Tabs", category: "navigation" },
  { id: "TextInput", importPath: "@mrmeg/expo-ui/components/TextInput", category: "form" },
  { id: "ThemeSelector", importPath: "@mrmeg/expo-ui/components/ThemeSelector", category: "form" },
  { id: "Toggle", importPath: "@mrmeg/expo-ui/components/Toggle", category: "form" },
  { id: "ToggleGroup", importPath: "@mrmeg/expo-ui/components/ToggleGroup", category: "form" },
  { id: "Tooltip", importPath: "@mrmeg/expo-ui/components/Tooltip", category: "overlay" },
  { id: "UploadQueue", importPath: "@mrmeg/expo-ui/components/UploadQueue", category: "media" },
  { id: "Video", importPath: "@mrmeg/expo-ui/components/Video", category: "media" },
];

// ---------------------------------------------------------------------------
// Derived helpers
// ---------------------------------------------------------------------------

export function getComponentCount(): number {
  return COMPONENTS.length;
}

export function getBlockCount(): number {
  return BLOCKS.length;
}
