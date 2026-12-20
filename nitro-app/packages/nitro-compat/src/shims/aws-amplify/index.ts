/**
 * `aws-amplify` needs React Native native modules (`@aws-amplify/react-native`)
 * that have no NitroUI build. The template uses a small part of it, and
 * `./cognito.ts` does that part on the user pool's API with `fetch`.
 */
import { configure, getConfig } from './cognito'

export const Amplify = { configure, getConfig }
