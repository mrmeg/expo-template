/**
 * `expo-constants`, as far as shared logic reads it: the app's version, which
 * the operations client sends as `X-App-Version` for the server's
 * minimum-version gate. The web app is always the version the server serves,
 * so it reports the repository's.
 */
import manifest from '../../../package.json'

const Constants = {
  expoConfig: {
    version: (manifest as { version?: string }).version ?? '0.0.0',
    hostUri: undefined as string | undefined,
  },
}

export default Constants
