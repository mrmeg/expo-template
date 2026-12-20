/**
 * The document every page is drawn in.
 *
 * The head carries the tokens as one `<style>` (`src/kit/tokens.ts`), the font
 * faces, and the script that resolves the visitor's theme before first paint
 * (`src/app/theme.ts`). `<html>` carries the request hints the server drew
 * with; the browser's first render reads them back (`src/app/hints.ts`).
 */
import { createRootRouteWithContext, HeadContent, Outlet, Scripts, useLocation } from '@tanstack/react-router'
import { useEffect, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'

import { getAppName } from '@/client/lib/identity'

import { startAuth } from '~/app/auth'
import { ErrorPage, NotFoundPage } from '~/app/Fallbacks'
import { HintsContext } from '~/app/hintsContext'
import { Shell } from '~/app/Shell'
import { THEME_BOOT_SCRIPT } from '~/app/theme'
import { OnboardingGate, useOnboardingGateSeen } from '~/features/onboarding/OnboardingGate'
import { getFontFaceCss, getTokenCss, SANS_LATIN_FONT } from '~/kit/tokens'
import type { RouterContext } from '~/router'
import globalCss from '~/styles/global.css?url'
import favicon from '@/assets/brand/favicon.svg?url'

/** Pure strings: the same for every request, so built once. */
const TOKEN_CSS = `${getFontFaceCss()}\n${getTokenCss()}`

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: getAppName() },
    ],
    links: [
      // Only Latin is preloaded; the other file loads when a page uses a character in its range.
      { rel: 'preload', href: SANS_LATIN_FONT, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
      { rel: 'stylesheet', href: globalCss },
      { rel: 'icon', type: 'image/svg+xml', href: favicon },
    ],
  }),
  shellComponent: Document,
  component: Root,
  notFoundComponent: NotFoundPage,
  errorComponent: ErrorPage,
})

function Document({ children }: { children: ReactNode }) {
  const { hints } = Route.useRouteContext()
  return (
    // The boot script may correct the stamps before React hydrates: they are the visitor's, not the tree's.
    <html
      lang={hints.language}
      data-theme={hints.scheme}
      data-contrast={hints.contrast}
      data-look={hints.look}
      // What the server knew, which the boot script leaves alone: the hydrating render reads these back.
      data-server-theme={hints.scheme}
      data-server-contrast={hints.contrast}
      data-server-look={hints.look}
      data-theme-preference={hints.themePreference}
      data-contrast-preference={hints.contrastPreference}
      data-rail={hints.railCollapsed ? 'collapsed' : undefined}
      data-onboarding-seen={hints.hasSeenOnboarding ? '1' : undefined}
      data-viewport-width={hints.viewportWidth}
      suppressHydrationWarning
    >
      <head>
        <style dangerouslySetInnerHTML={{ __html: TOKEN_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

/** Routes that render outside the app shell (no rail, no top bar), matching Expo's root stack. */
const SHELLLESS_PATHS = new Set(['/billing/return'])

function isShelllessPath(pathname: string): boolean {
  const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  return SHELLLESS_PATHS.has(normalized)
}

function Root() {
  const { i18n, hints } = Route.useRouteContext()
  const hasSeenOnboarding = useOnboardingGateSeen(hints.hasSeenOnboarding)
  const pathname = useLocation({ select: location => location.pathname })
  const shellless = isShelllessPath(pathname)
  // In the browser only, after hydration: the session is the visitor's, and the server has no token.
  useEffect(startAuth, [])
  return (
    <HintsContext value={hints}>
      <I18nextProvider i18n={i18n}>
        {!hasSeenOnboarding
          ? <OnboardingGate />
          : shellless
            ? <Outlet />
            : (
                <Shell>
                  <Outlet />
                </Shell>
              )}
      </I18nextProvider>
    </HintsContext>
  )
}
