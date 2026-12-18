/**
 * The shell's own strings, under `web.`. The rest are the Expo app's
 * (`client/features/i18n/translations`), and each feature's web-only strings
 * live beside it (`src/features/<name>/strings.ts`, under `web.<name>.`).
 */
const en = {
  nav: {
    primary: 'Primary',
    explore: 'Explore',
    media: 'Media',
    profile: 'Profile',
    settings: 'Settings',
    collapse: 'Collapse sidebar',
    expand: 'Expand sidebar',
    skip: 'Skip to content',
  },
  notFound: {
    title: 'Page not found',
    description: 'Nothing lives at this address.',
    home: 'Back to Explore',
  },
  error: {
    title: 'Something went wrong',
    description: 'The page could not be shown. Try again, or come back in a moment.',
    retry: 'Try again',
  },
  notification: {
    dismiss: 'Dismiss',
  },
}

export default en
export type WebTranslations = typeof en
