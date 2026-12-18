/** See `./index.tsx`: Clerk does not run on NitroUI, so nothing is cached. */
export const tokenCache = {
  getToken: (): Promise<null> => Promise.resolve(null),
  saveToken: (): Promise<void> => Promise.resolve(),
  clearToken: (): void => {},
}
