/** `expo-splash-screen`. The NitroUI window shows the app as soon as it mounts, so there is nothing to hold or hide. */
export function preventAutoHideAsync(): Promise<boolean> {
  return Promise.resolve(true)
}

export function hideAsync(): Promise<void> {
  return Promise.resolve()
}

export function hide(): void {}

export function setOptions(): void {}
