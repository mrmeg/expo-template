/**
 * `expo-constants`: the parts of the app config the template reads. The values
 * come from this app's `app.json` and `package.json`; there is no Expo SDK
 * and no Metro host, so `sdkVersion` and `hostUri` are absent.
 */
import app from '../app.json'
import manifest from '../package.json'

const expoConfig: { name: string; version: string; sdkVersion?: string; hostUri?: string; extra?: Record<string, unknown> } = {
  name: app.name,
  version: manifest.version,
}

const Constants = {
  expoConfig: expoConfig,
  executionEnvironment: 'bare' as const,
  appOwnership: null,
  isDevice: true,
  statusBarHeight: 0,
}

export default Constants
