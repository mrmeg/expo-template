/** True in the dev server, false in a production build (`define` in `vite.config.ts`). The shared source reads it. */
declare const __DEV__: boolean

/** Expo SDK version (`<major>.0.0`) read from the installed `expo` package at build time (`define` in `vite.config.ts`). */
declare const __EXPO_SDK_VERSION__: string | undefined
