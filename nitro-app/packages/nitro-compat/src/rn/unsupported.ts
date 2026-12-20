/**
 * What the template asked of React Native that NitroUI cannot do.
 *
 * Each name is recorded once and, in a development build, logged once, so
 * running the app and reading the log gives the list of differences.
 */
import { dbg } from './debug'

const seen = new Map<string, string | undefined>()

export function noteUnsupported(name: string, detail?: string): void {
  if (seen.has(name)) return
  seen.set(name, detail)
  if (__DEV__) {
    // `info`, not `warn`: NitroUI's development overlay counts warnings in a pill over the tab bar.
    const line = detail === undefined ? `[rn] not on NitroUI: ${name}` : `[rn] not on NitroUI: ${name} (${detail})`
    console.info(line)
    dbg(line)
  }
}

/** The names recorded so far, sorted. */
export function unsupportedReport(): string[] {
  return [...seen.entries()]
    .map(([name, detail]) => (detail === undefined ? name : `${name} (${detail})`))
    .sort()
}
