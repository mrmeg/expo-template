/**
 * The title and description of every page: one table, two readers.
 *
 * - The server puts them in the HTML. Every page file in `app/` declares
 *   `export const generateMetadata = routeMetadata`, so a crawler or a link
 *   preview, which may never run the app's JavaScript, reads the page's own.
 * - The browser keeps them right from page to page: `RouteSeo`, mounted once in
 *   `RootLayout`. A screen that knows more (a translated title, a fuller
 *   description) renders its own `<Seo>`, which wins over it.
 *
 * Gallery pages come from the registries, so a new component, block, look or
 * screen template needs no edit here. Any other new page needs an entry:
 * `__tests__/pageSeo.test.ts` fails for a page that has none.
 */

import type { GenerateMetadataFunction } from "expo-server";

import {
  APP_PAGES,
  destinationHref,
  GALLERY_HOME,
  IS_GALLERY_APP,
  NAV_DESTINATIONS,
} from "@/client/features/navigation/navDestinations";
import { getAppName, isNamedApp } from "@/client/lib/identity";
import { LOOK_TOOLS } from "@/client/showcase/filters";
import { DEMO_LOOKS } from "@/client/showcase/looks";
import { BLOCKS, COMPONENTS, SCREEN_TEMPLATES } from "@/client/showcase/registry";

/** The app's own name once it has one (`bun run init`). */
export const SITE_NAME = isNamedApp() ? getAppName() : "Expo Template";

export interface PageSeo {
  title: string;
  description?: string;
  /** Keep the page out of search results. */
  noindex?: boolean;
}

const page = (name: string, description?: string): PageSeo => ({
  title: `${name} - ${SITE_NAME}`,
  description,
});

const missing = (name: string): PageSeo => ({ ...page(`${name} not found`), noindex: true });

/** `/(main)/(demos)/looks/` → `/looks`: the address, without route groups. */
function publicPath(route: string): string {
  return route.replace(/\/\([^/]+\)/g, "").replace(/\/+$/, "") || "/";
}

/** The page the component gallery starts on. */
const GALLERY_SEO: PageSeo = {
  title: IS_GALLERY_APP ? SITE_NAME : page("Component gallery").title,
  description:
    "A starting point for an app on iOS, Android and the web from one Expo codebase, with the design system, the server and the release checks in place.",
};

/** What the template's own tabs say about themselves; an app writes its own. */
const GALLERY_APP_PAGES: [string, PageSeo][] = [
  ["/media", page("Media", "Upload, compress, and manage photos and videos with cloud storage.")],
  ["/profile", page("Profile", "User profile screen with avatar, stats, and editable sections.")],
  ["/settings", page("Settings", "Settings screen with theme, language, and preferences.")],
];

/**
 * A plain first description for each of an app's own tabs and pages, so a new app
 * passes `bun run server-html`. Search results show it: write your own here, a
 * sentence about what each page holds, keyed by its address ("/", "/orders").
 */
const OWN_DESCRIPTIONS: Record<string, string> = {};

function ownPageSeo(name: string, label: string): PageSeo {
  const written = OWN_DESCRIPTIONS[destinationHref(name)];
  if (name === "index") {
    return { title: SITE_NAME, description: written ?? `${SITE_NAME} for iOS, Android and the web.` };
  }
  return page(label, written ?? `${label} in ${SITE_NAME}.`);
}

const PAGES = new Map<string, PageSeo>([
  ...[...NAV_DESTINATIONS, ...APP_PAGES].map(({ name, label }): [string, PageSeo] => [
    destinationHref(name),
    ownPageSeo(name, label),
  ]),
  [GALLERY_HOME, GALLERY_SEO],
  ...(IS_GALLERY_APP ? GALLERY_APP_PAGES : []),
  [
    "/components",
    page(
      "Components",
      "Every themed primitive in @mrmeg/expo-ui, rendered live: form, feedback, navigation, overlay, layout, media, and typography.",
    ),
  ],
  [
    "/blocks",
    page(
      "Blocks",
      "Composed sections between a component and a full screen, starting with a sign-in form that shows the product beside it.",
    ),
  ],
  [
    "/templates",
    page(
      "Screen templates",
      "Finished screens with routing, state, and theming wired: dashboards, chat, pricing, settings, onboarding, and more.",
    ),
  ],
  [
    "/looks",
    page(
      "Looks",
      "Style references for the @mrmeg/expo-ui base design system: Refined (the default), Classic, Meridian, Glass and Editorial, each with colors, type, shape and a copyable snippet.",
    ),
  ],
  ["/media-lab", page("Media lab", "The image, video, audio and media viewer components, checked against a list of sample files.")],
  ["/form-demo", page("Form validation", "Common form validation patterns, built with the kit's form components.")],
  ["/auth-demo", page("Auth demo", "Sign-in, sign-up and signed-in content, with Clerk or AWS Cognito.")],
  [
    "/server-alpha",
    page("Expo Router server alpha", "A template baseline for Expo Router API routes, middleware, and data loaders."),
  ],
  ["/sync-issues", { ...page("Couldn't sync", "Changes made on this device that have not been saved yet."), noindex: true }],
  [
    "/tasks",
    page(
      "Tasks",
      "A to-do list built on operations: one definition per read and write, served to the app, web loaders and assistants.",
    ),
  ],
  ["/developer", page("Developer tools", "The app's environment, configuration, stored data and debugging tools on one screen.")],
  ["/onboarding", page("Onboarding", "A paged first-launch flow with Next and Skip, built from one component.")],
  ["/billing/return", { ...page("Billing", "Where Stripe sends a customer back to after checkout."), noindex: true }],
  ...SCREEN_TEMPLATES.map((template): [string, PageSeo] => [
    publicPath(template.route),
    page(
      `${template.label} screen template`,
      `${template.description}. A screen to copy into an Expo app, for iOS, Android and the web.`,
    ),
  ]),
  // The live screen is above; this is the page with its code.
  ...SCREEN_TEMPLATES.map((template): [string, PageSeo] => [
    `/templates/${template.id}`,
    page(
      `${template.label} template code`,
      `Where the ${template.label} screen template is in the repo, and how to put it in your app.`,
    ),
  ]),
  ...LOOK_TOOLS.map((tool): [string, PageSeo] => [publicPath(tool.route), page(tool.label, `${tool.description}.`)]),
  ...COMPONENTS.map(({ id }): [string, PageSeo] => [
    `/components/${id}`,
    page(`${id} component`, `${id} from @mrmeg/expo-ui: live preview, variants, and a copyable import.`),
  ]),
  ...BLOCKS.map((block): [string, PageSeo] => [`/blocks/${block.id}`, page(`${block.label} block`, block.description)]),
  ...DEMO_LOOKS.map(({ look }): [string, PageSeo] => [
    `/looks/${look.id}`,
    page(`${look.name} look`, look.description ?? `The ${look.name} look for @mrmeg/expo-ui.`),
  ]),
]);

/** Pages whose id has no entry above. */
const MISSING_BY_SECTION: [prefix: string, seo: PageSeo][] = [
  ["/components/", missing("Component")],
  ["/blocks/", missing("Block")],
  ["/templates/", missing("Screen template")],
  ["/looks/", missing("Look")],
  // The screen fetches its pattern, then sets that pattern's own title.
  ["/server-alpha/", page("Server pattern", "One Expo Router server pattern, read from its route parameter and an API route.")],
];

const PAGE_NOT_FOUND = missing("Page");

export function seoForPath(pathname: string): PageSeo {
  const path = publicPath(pathname);
  return (
    PAGES.get(path) ??
    MISSING_BY_SECTION.find(([prefix]) => path.startsWith(prefix))?.[1] ??
    PAGE_NOT_FOUND
  );
}

/**
 * The server's half. A route file must declare it (`export const
 * generateMetadata = routeMetadata`), not re-export it: Expo's Babel plugin
 * strips only the declaration from the browser bundle.
 */
export const routeMetadata: GenerateMetadataFunction = (request) => {
  // No request in a static export, where the document keeps its default tags.
  if (!request) return null;
  const { title, description, noindex } = seoForPath(new URL(request.url).pathname);
  return {
    title,
    description,
    ...(noindex ? { robots: "noindex" } : {}),
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary", title, description },
  };
};
