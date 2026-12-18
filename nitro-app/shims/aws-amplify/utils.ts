/** See `./index.ts`. Only the `auth` channel exists. */
import { dispatch, listen } from './cognito'

export const Hub = {
  listen,
  dispatch(_channel: string, event: { event: string }): void {
    dispatch(event.event)
  },
}
