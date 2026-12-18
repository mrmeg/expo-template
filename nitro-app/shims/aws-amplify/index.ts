/**
 * `aws-amplify` needs React Native native modules (`@aws-amplify/react-native`)
 * that have no NitroUI build. With the Cognito env set, sign-in calls reject
 * with this message instead of failing somewhere inside the SDK.
 */
export const UNAVAILABLE = 'Cognito sign-in through aws-amplify is not available on NitroUI.'

export const Amplify = {
  configure(): void {},
  getConfig(): Record<string, never> {
    return {}
  },
}
