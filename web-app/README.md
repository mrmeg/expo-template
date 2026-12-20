# Template on the web, without React Native Web

The template's web build as a React DOM app: [TanStack Start](https://tanstack.com/start)
on Vite, server-rendered per request, behind the same Bun request handler the
Expo web build uses (`server/http/createHandler.ts`). It exists because NitroUI
has no web target, so an app that moves its phones to NitroUI needs its web
build from somewhere else.

It shares everything that is not a view with the Expo and NitroUI apps, and
draws with the reusable `@mrmeg/web-ui` workspace package (`packages/web-ui/`):

- **Shared, imported unchanged:** `core/`, `client/logic/` (including auth flow,
  media library, form demo validation, onboarding steps, showcase filters and
  playgrounds), `client/features/*/hooks/`, the operations client and its React
  Query bindings, the auth, billing and media clients and stores, the
  translations, the showcase registry, the icon glyphs, the kit's tokens, and
  all of `server/`.
- **Reusable package (`packages/web-ui`, `@mrmeg/web-ui`):** all 53 Radix and
  CSS Modules components (including BlurHash and lazy ThumbHash placeholders,
  i18n labels, high-contrast focus rings), token CSS generator, parameterized
  Vite plugin (`createWebTemplatePlugin`), SSR hints/theme helpers, platform
  stand-ins, and Bun server factory (`createWebServer`).
- **Written here (`src/`):** the template's own routes (`src/routes/`), pages
  (`src/features/`), and thin `vite.config.ts` / `server.ts`.

The build enforces that line. A file that imports `react-native`, an `expo-*`
module or any other native view dependency fails, and the message names who
imported it. [`AGENTS.md`](AGENTS.md) has the rules for changing the app.

## Run it

This is its own package with its own install. It is not one of the
repository's workspaces, but it imports the repository's source, so both
installs are needed.

```sh
bun install            # at the repository root, once
cd web-app
bun install
bun run dev            # http://localhost:3100
```

`bun run dev` is Vite's dev server under Node, with hot updates. For what a
deployment runs:

```sh
bun run build          # dist/client and dist/server, precompressed
bun run start          # the Bun server, http://localhost:3000 (PORT to change it)
```

`.env` is read from the repository root and then from this directory, with
the names the Expo app uses (`EXPO_PUBLIC_*` for the browser, the server's own
for the server). With no `.env` every page still opens: auth, billing, media
and the database each show a not-configured state that says what to set.

| Command | What it does |
|---|---|
| `bun run dev` | Dev server on port 3100 |
| `bun run build` | Production build into `dist/`, then gzip and Brotli copies of the static files |
| `bun run start` | The production server: static files, security headers, rate limits, compression, the API, then the page render |
| `bun run typecheck` | Type-checks this app's files; counts the shared source's separately |
| `bun run test` | `tests/`: request hints, the theme boot script, the resolver's rule, token names |

## What is here

| URL | Page |
|---|---|
| `/` | Explore: the gallery and the demos, with search |
| `/components`, `/components/<Name>` | The kit's gallery, one page per component, from the shared registry |
| `/looks`, `/looks/<id>`, `/looks/material-lab`, `/looks/themed-showcase`, `/looks/surface-lab` | Looks gallery, live look previews with reference tables, and the Material lab, Themed showcase and Surface lab tools |
| `/templates`, `/screen-*`, `/detail-hero` | Screen templates, one page per template |
| `/blocks`, `/blocks/<id>` | Blocks gallery, one page per block |
| `/media-lab` | Media processing lab: fixtures, compression, conversion, thumbnails |
| `/media` | The media library: list, view, select, delete, upload |
| `/profile` | Sign-in and sign-up flows (Cognito or Clerk), the account, preferences, billing |
| `/auth-demo` | AuthWrapper demo, live auth state monitor, and signed-in user details |
| `/billing/return` | Where checkout and the customer portal come back to |
| `/settings` | Theme, contrast, style (Refined, Lumen, Lumen lit), language, and what this build is |
| `/tasks` | The Tasks demo, on operations, with its board loaded during the page request |
| `/form-demo` | Form validation |
| `/server-alpha`, `/server-alpha/<pattern>` | Server rendering patterns |
| `/developer` | Configuration, storage and session tools |
| `/onboarding` | The onboarding flow, as a demo |
| `/api/*` | The Expo app's API routes, by forwarding to the same modules |

URLs match the Expo web build's for the same screens, so one can replace the
other on a domain.

### Not ported

- **The native system file picker** (`expo-image-picker`): a browser picks files
  with a file input or drag-and-drop; image compression, HEIC conversion,
  FFmpeg.wasm video conversion, thumbnails, and the upload queue run the same
  pipeline as Expo web.

## How it is put together

```
web-app/
  server.ts            the production server: Bun.serve around createHandler
  vite.config.ts       Vite, TanStack Start, and the plugin below
  vite/template.ts     resolves shared source and refuses view dependencies
  src/
    router.tsx         one router, query client and i18n instance per request
    routes/            route files: a loader, a head, a component, no logic
    routes/api/        forwards to the Expo app's app/api/**/+api.ts modules
    app/               the shell, request hints, theme, i18n, auth start
    kit/               the component kit (Name.tsx + Name.module.css)
    features/<name>/   a feature's pages and its web-only strings
    platform/          stand-ins for the few native modules shared logic reads
    styles/global.css  reset and base rules
  tests/
```

**One server.** `server.ts` gives `createHandler` a function that renders a
page, where the Expo build gives it Expo's. Static files, security headers,
CORS, rate limits and compression are the same code in both. A deployment runs
`bun run build && bun run start` from this directory, after an install at the
root and one here.

**The first render.** The server draws every page in the visitor's scheme,
contrast level and language, from cookies the browser keeps current
(`src/app/hints.ts`, `src/app/theme.ts`). A script in the head corrects the
scheme before first paint when the stored preference and the cookie disagree.
No markup depends on the scheme, so the tree hydrates as drawn.

**Tokens.** Colors, spacing, radii, type and motion are the Expo kit's
constants, turned into CSS variables once (`src/kit/tokens.ts`). A fork that
re-brands changes the constants and all three apps follow.

**Dev runs under Node, production under Bun.** Under `bunx --bun vite dev`,
Bun loads a package's CommonJS build for the server's own imports while Vite
loads the ES build, and the two copies of React Query do not share a provider.
Node resolves both the same way. The production server has no such split.

## Checks

```sh
bun run typecheck
bun run test
```

Neither exercises server rendering or hydration. After a change to a page,
open it against `bun run dev` and then `bun run build && bun run start`, at
phone and desktop width, in light and dark, with the console open. A hydration
warning is a bug.

A change to shared source changes the Expo app too: run `bun run verify` at
the root.
