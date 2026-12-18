/**
 * `@sentry/react-native` has no NitroUI build. The template loads it only when
 * `EXPO_PUBLIC_SENTRY_DSN` is set; with these no-ops a DSN is accepted and
 * nothing is reported.
 */
import type { ComponentType } from 'react'

export function init(): void {}
export function captureException(_error?: unknown, _hint?: Record<string, unknown>): string {
  return ''
}
export function captureMessage(): string {
  return ''
}
export function setUser(): void {}
export function setTag(): void {}
export function setContext(): void {}
export function addBreadcrumb(): void {}
export function withScope(run: (scope: Record<string, () => void>) => void): void {
  run({ setTag() {}, setExtra() {}, setContext() {}, setLevel() {} })
}
export function wrap<P>(component: ComponentType<P>): ComponentType<P> {
  return component
}
export function reactNavigationIntegration(): { registerNavigationContainer(): void } {
  return { registerNavigationContainer() {} }
}
export function mobileReplayIntegration(): Record<string, never> {
  return {}
}
