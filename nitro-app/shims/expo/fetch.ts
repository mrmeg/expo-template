/** `expo/fetch` on the runtime's own `fetch`. Expo's adds response streaming, which nothing here reads. */
export const fetch: typeof globalThis.fetch = (input, init) => globalThis.fetch(input, init)
