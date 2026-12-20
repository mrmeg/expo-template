/**
 * `expo-constants`, as far as shared logic reads it: the app's version (sent
 * as `X-App-Version` for the server's minimum-version gate) and the installed
 * Expo SDK version (injected at build time from `expo/package.json`).
 */
import manifest from '../../../package.json'

const Constants = {
  expoConfig: {
    version: (manifest as { version?: string }).version ?? '0.0.0',
    sdkVersion: typeof __EXPO_SDK_VERSION__ === 'string' ? __EXPO_SDK_VERSION__ : undefined,
    hostUri: undefined as string | undefined,
  },
}

export default Constants
