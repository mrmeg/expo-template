## Web app guidance

The template's web build without React Native Web: React DOM on TanStack Start
and Vite, served by the same Bun request handler as the Expo web build
(`server/http/createHandler.ts`). `README.md` says how to run it. This file is
the rules for changing it.

### What is shared and what is not

Logic is shared with the Expo and NitroUI apps. Views are not.

- **Shared, imported unchanged** with `@/…` (the repository root): `core/`,
  `client/logic/`, `client/lib/` (the operations client, the query client, the
  API helpers), the auth and billing clients and stores under
  `client/features/`, hooks there that hold no view (`useTasksBoard`), the
  translations, the showcase registry, the icon glyphs, the kit's constants
  (`@mrmeg/expo-ui/constants`), `shared/`, and all of `server/`.
- **Written here**: `@mrmeg/web-ui` (`packages/web-ui/`) holds the reusable
  component kit (`src/kit/`), design tokens, SSR preference helpers (`src/ssr/`),
  platform stand-ins (`src/platform/`), Vite resolver plugin (`src/vite/`), and
  Bun server wrapper (`src/server/`). The app itself (`src/`) is a thin consumer:
  `src/features/<name>/` holds a feature's pages, `src/routes/` the route files,
  and `src/app/` the shell and app-level wiring.
- `@mrmeg/web-ui/vite` (`createWebTemplatePlugin`) enforces the line: a file
  that imports `react-native`, an `expo-*` module, `@rn-primitives/*` or any
  other native view dependency fails the build, and the message names the
  importer. The few modules shared logic reads from them have stand-ins in
  `packages/web-ui/src/platform/` (`Platform.OS`, the app version, the
  request's headers, AsyncStorage over `localStorage`). If shared logic you
  need sits in a file with a view import, move the logic to a file without one
  in the repository (`client/logic/` for framework-free modules, or
  `client/features/<name>/hooks/` for view-free React hooks) and import that
  from both apps. Do not copy it.
- A file only native can run gets a `.native` sibling in the repository, with
  the plain file as the web's (`packages/media/src/client/nativeFile.ts`).
  A lazy `import()` of a native module is not enough: Metro tolerates it, this
  build has to resolve it.
- A change to shared source is a change to the Expo app too: run the
  repository's own checks for it (`bun run verify` at the root).

### Routes and server code

- Route files hold no logic. A page route names its `loader`, `head` and
  `component` and imports the page from `src/features/`. Give a route the
  Expo web build's URL for the same screen.
- A new server function is an operation (`bun run generate operation
  <domain.verb>` at the root), reached through `/api/ops`, never a new
  route here. The `src/routes/api/` files only forward to the Expo app's
  `app/api/**/+api.ts` modules, so both servers answer alike.
- Code that runs only on the server goes in the `.server()` branch of
  `createIsomorphicFn` or in a `createServerFn` handler, and loads `server/`
  with `await import()` inside that body. `src/features/tasks/loader.ts` is
  the pattern. The build drops the branch from the browser bundle; a static
  import of `@/server/…` in a page would ship server code to the browser.
- The server has no DOM, no `localStorage` and no session. Anything the first
  render needs comes off the request (`src/app/hints.ts`): the scheme, the
  contrast level, the preference behind each, the language, the rail. A
  preference a control has to show on first paint rides in a cookie beside its
  `localStorage` value (`src/app/theme.ts`), so the server draws the control
  as the visitor left it. The session is read
  after hydration (`src/app/auth.ts`), so a page's first render is its
  signed-out or session-neutral state, and `useHydrated()` gates what depends
  on the browser.
- The router, the query client and the i18n instance are made per request
  (`src/router.tsx`). Never hold response data at module scope.

### The kit (`packages/web-ui/src/kit/`, imported from `@mrmeg/web-ui`)

- One component per file: `Name.tsx` with `Name.module.css` beside it. Names,
  variants and sizes are the Expo kit's (`packages/ui/src/components`,
  `packages/ui/docs/components/<Name>.md`); props are the DOM's (`onClick`,
  `className`, native attributes, `children`). Class names join with `cx()`.
- Behavior comes from Radix primitives (`import { Dialog } from 'radix-ui'`),
  the DOM counterpart of the Expo kit's `@rn-primitives`. Do not hand-roll
  focus traps, roving focus, dismissal or ARIA wiring.
- Styles read tokens and nothing else: `var(--c-*)` colors, `--space-*`,
  `--radius-*`, `--duration-*`, `--ease-enter|exit|move`, `--shadow-*`,
  `--overlay-border`, `--focus-ring`, `--font-*` (`src/kit/tokens.ts` lists
  them; they come from the Expo kit's constants). No hex colors and no
  hand-picked radii. Font sizes are in `rem`.
- Never branch markup on the color scheme. The variables switch with
  `<html data-theme>`; the server may not know the scheme, and the tree must
  hydrate as drawn.
- Every interactive element has hover (inside `@media (hover: hover)`),
  pressed, `:focus-visible` (the global ring, or `box-shadow:
  var(--focus-ring)` on the element that should carry it) and disabled states.
  A touch target is at least 44px under `@media (pointer: coarse)`; a field's
  font is at least 16px there. Motion uses the duration and easing tokens and
  the global reduced-motion rule turns it off.
- A floating surface (dialog, menu, popover, toast) has one edge:
  `box-shadow: var(--shadow-soft)` with `border: 1px solid
  var(--overlay-border)`, which is transparent in light and a hairline in dark.
- Radii by role, from `docs/brand.md`: 4 for checkboxes and chips, 8 for
  controls and menu items, 14 for tiles and dialogs, 24 for hero media, full
  for pills and avatars.
- A form control's `required` is announced (`aria-required`), not enforced:
  Radix would put it on a hidden input, and the browser's own validation then
  blocks the form on a field nobody can focus. Forms validate themselves and
  set `noValidate`.
- The toast floats above every overlay. An overlay that closes on a press
  outside asks `isToastPress` first (`src/kit/toastPress.ts`), so dismissing a
  toast does not close the dialog under it.
- A component with a demo file is in the gallery: add
  `src/features/gallery/demos/<Id>.tsx` (the registry's id, default export, a
  list of `<Example>`s) and export the component from `src/kit/index.ts`.

### Pages

- A page is `<Page>` with a `<PageHeader>` and sections. One 16px inset, from
  `Page`; the column is capped on wide screens (`width`). Sections are
  separated by a heading and space, never by a box. Lists and settings are
  `ItemGroup` rows with inset hairlines. Cards are for collection items and
  single pressable objects only, and never nest.
- Cover every state: loading (a `Skeleton` in the shape of the content),
  empty, error with a way out (`EmptyState`), disabled, and not configured
  when the feature's env is missing. A blank `.env` must leave every page
  explorable.
- Copy follows `docs/brand.md`: sentence case, no em dashes, no hype, no
  invented people, quotes or metrics. Sample figures say they are samples.
  The teal accent shows once per view at most.
- Strings come from `t()`. Use the Expo app's keys where they exist
  (`client/features/i18n/translations/en.ts`); a string only the web app shows
  goes in `src/features/<name>/strings.ts` (`export const strings = { en, es
  }`), which lands under `web.<name>.` with no shared file to edit. Gallery
  demos are specimens for developers and are written in English in place.
- Icons are `<Icon name>` from the shared glyph tables. A new name goes in
  `client/icons.json` at the root, then `bun run gen`.

### Checks

- `bun run typecheck` fails only for this app's files and counts the
  repository's separately. `bun run test` runs `tests/`: the request hints,
  the boot script, the resolver's rule, and every `var(--…)` a stylesheet
  reads against the names that are defined (a misspelt token fails silently in
  a browser). `tests/setup.ts` gives a test the same platform stand-ins the
  build uses.
- Jest and `tsc` do not exercise server rendering or hydration. Verify a page
  in a browser at phone and desktop width, in light and dark, against `bun run
  dev` and then `bun run build && bun run start`, with the console open: a
  hydration warning is a bug.
- `bun run dev` runs Vite under Node, as the Expo dev server runs the API
  routes under Node. Do not switch it to `bunx --bun`: Bun 1.3 loads a
  package's CommonJS build for the server's own imports while Vite loads the
  ES build, and the two copies of React Query do not share a provider.
