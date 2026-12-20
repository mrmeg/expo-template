# `@mrmeg/web-ui`

Reusable React DOM component kit, design tokens, SSR preference helpers, Vite
resolver plugin, platform stand-ins, and Bun production server wrapper for web
apps built beside an Expo template repository.

## Exports

| Entry point | Purpose |
| --- | --- |
| `@mrmeg/web-ui` | All DOM components, `cx`, `notify`, `Icon`, `registerIcons`, `IconName` |
| `@mrmeg/web-ui/kit/<Name>` | Direct single-component subpath imports (e.g. `MediaGrid`, `MediaViewer`, `blurhash`, `thumbhash`) |
| `@mrmeg/web-ui/tokens` | `getTokenCss`, `buildLookTokenCss`, `getFontFaceCss`, `SANS_LATIN_FONT` |
| `@mrmeg/web-ui/ssr` | Request hints (`readRequestHints`, `hintsFromHeaders`, `HintsContext`), theme/contrast/look hooks, `THEME_BOOT_SCRIPT`, `useViewport` |
| `@mrmeg/web-ui/ssr/pageScroll` | `useWebPageScroll`, which drives the template app's page-scroll state machine (`client/logic/navigation/pageScroll.ts`); only a repository that has that file can import it |
| `@mrmeg/web-ui/vite` | `createWebTemplatePlugin`, `loadEnvFiles`, `readPublicEnv`, `readExpoSdkVersion`, `isClerkSelected`, `PLATFORM_MODULES`, `PLATFORM_DIR` |
| `@mrmeg/web-ui/server` | `createWebServer`, `loadEnvFiles` |
| `@mrmeg/web-ui/styles/global.css` | Base reset, typography, focus-visible ring, reduced-motion rules, and look utility classes |
| `@mrmeg/web-ui/platform/<name>` | Stand-in modules for shared logic (`react-native`, `expo-constants`, `expo-server`, `async-storage`, `expo-ui-hooks`, `clerk-client`) |

## Using `@mrmeg/web-ui` in a second app

### 1. Install the package

In your web app's `package.json`:

```json
{
  "dependencies": {
    "@mrmeg/web-ui": "workspace:*"
  }
}
```

### 2. Configure Vite (`vite.config.ts`)

Point `createWebTemplatePlugin` at your app root and shared repository root:

```ts
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { createWebTemplatePlugin, loadEnvFiles, readExpoSdkVersion } from '@mrmeg/web-ui/vite'

const root = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(root, '..')

export default defineConfig(({ mode }) => {
  loadEnvFiles([repoRoot, root], mode)
  return {
    root,
    publicDir: resolve(repoRoot, 'public'),
    server: { port: 3100, fs: { allow: [repoRoot] } },
    define: {
      __DEV__: JSON.stringify(mode !== 'production'),
      __EXPO_SDK_VERSION__: JSON.stringify(readExpoSdkVersion(repoRoot)),
    },
    plugins: [
      createWebTemplatePlugin({
        root,
        repoRoot,
        mode,
        // Optional: restrict or override local workspace packages resolved from source.
        // An absolute directory outside repoRoot (the template's packages/ui checked out
        // beside another app) is read as the repository's own source.
        workspacePackages: ['ui', 'ops', 'media', 'email'],
      }),
      tanstackStart(),
      viteReact(),
    ],
  }
})
```

### 3. Wire tokens, icons, and SSR hints in `__root.tsx`

```tsx
import { appIcons } from '@/client/icons.generated'
import { registerIcons } from '@mrmeg/web-ui'
import { HintsContext, THEME_BOOT_SCRIPT } from '@mrmeg/web-ui/ssr'
import globalCss from '@mrmeg/web-ui/styles/global.css?url'
import { getFontFaceCss, getTokenCss, SANS_LATIN_FONT } from '@mrmeg/web-ui/tokens'

registerIcons(appIcons)

// Pass any custom Look objects your app renders under `data-look`.
const TOKEN_CSS = `${getFontFaceCss()}\n${getTokenCss(undefined, { looks: myLooks })}`
```

### 4. Production Bun server (`server.ts`)

```ts
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createWebServer } from '@mrmeg/web-ui/server'
import { createHandler } from '../server/http/createHandler'

const root = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(root, '..')

const server = await createWebServer({
  root,
  repoRoot,
  createHandler,
})
server.start()
```

If your repository does not provide `createHandler`, omit it and `createWebServer` serves `dist/client` and falls through to `dist/server/server.js` directly.
