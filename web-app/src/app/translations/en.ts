/**
 * The shell's own strings, under `web.`. The rest are the Expo app's
 * (`client/features/i18n/translations`), and each feature's web-only strings
 * live beside it (`src/features/<name>/strings.ts`, under `web.<name>.`).
 */
const en = {
  nav: {
    primary: 'Primary',
    explore: 'Explore',
    overview: 'Overview',
    library: 'Library',
    app: 'App',
    components: 'Components',
    blocks: 'Blocks',
    templates: 'Templates',
    looks: 'Looks',
    categories: 'Categories',
    all: 'All',
    allBlocks: 'All blocks',
    media: 'Media',
    profile: 'Profile',
    settings: 'Settings',
    searchPlaceholder: 'Search…',
    searchAriaLabel: 'Search the library on Explore',
    collapse: 'Close sidebar',
    expand: 'Open sidebar',
    openNavigation: 'Open navigation',
    goBack: 'Go back',
    skip: 'Skip to content',
    themeLabel: 'Theme: {{value}}',
    themeSystem: 'System ({{scheme}})',
    themeLight: 'Light',
    themeDark: 'Dark',
    toggleTheme: 'Toggle theme',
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
